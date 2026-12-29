/* WHITEOUT — riding with other people. Your crew shows up on the same hill as you, in their own
   clothes, doing what they are really doing. Four ways to do it:
   RIDE TOGETHER      any mountain, no clock: stay close and it pays
   RACE               top of a run to the bottom of it. Land tricks for speed
   JAM                three minutes, most points
   LAST ONE STANDING  the endless mountain, the same one for everybody, with the slide coming
   Everyone runs their own ride and says where they are a dozen times a second; net.js carries it.
   Mixed into Game. */
import * as THREE from "../vendor/three.module.min.js";
import { Net, newCode, cleanCode, cleanName, num, MAX_CREW } from "./net.js";
import { Rider, GRABS } from "./rider.js";
import { RIDERS } from "./figure.js";
import { Trail } from "./fx.js";
import { box, merge, flat } from "./world.js";
import { fmt } from "./ui.js";

const $ = (id) => document.getElementById(id), PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const near = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
const HZ = 13, INK = ["#e8b23a", "#e2643c", "#5fc0c8", "#a77be0", "#7fc864", "#ef86ae", "#f0f0e6", "#5f8fe0"];
const PLACES = ["day", "tour", "abel", "endless"], PLACE_N = ["MOUNT CAIN", "WEST BOWL", "MOUNT ABEL", "ENDLESS"];
const GAMES = [
  { n: "RIDE TOGETHER", t: "NO CLOCK. STICK TOGETHER, IT PAYS" },
  { n: "RACE", t: "FIRST ONE DOWN. TRICKS GIVE YOU SPEED" },
  { n: "3 MINUTE JAM", t: "MOST POINTS WINS. G TAKES YOU BACK UP" },
  { n: "LAST STANDING", t: "SAME MOUNTAIN, SAME SLIDE. DON'T GET BURIED" },
];
const JAMS = [["THE SUMMIT", null], ["TERRAIN PARK", "park"]], JAM_T = 180, RACE_CAP = 300, LATE = 45;
const SHOUTS = ["LET'S GO!", "WAIT UP!", "DROPPING!", "SEND IT!"], ORD = ["1ST", "2ND", "3RD", "4TH", "5TH", "6TH", "7TH", "8TH"];
const GK = Object.keys(GRABS), IN = { lodge: 1, line: 2, lift: 3, skin: 4, steps: 5, pick: 5, ff: 5 }, WHERE = ["", "IN THE LODGE", "IN THE LINEUP", "ON THE T-BAR", "SKINNING", "CHANGING OVER"];
const time = (s) => Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60).toFixed(2);

/* What one rider says about themselves: name, lowest, highest, decimals. The order is the format. */
const WIRE = [["T", 0, 1e13, 0], ["ph0", 0, 5, 0], ["fl", 0, 65535, 0], ["x", -9e3, 9e4, 2], ["d", -9e3, 9e6, 2], ["y", -9e6, 9e4, 2], ["th", -1e3, 1e3, 2], ["ph", -1e3, 1e3, 2], ["v", 0, 90, 1], ["vy", -90, 90, 1],
  ["steer", -1, 1, 2], ["lay", 0, 1.5, 2], ["stand", 0, 1, 2], ["spin", -99, 99, 2], ["flip", -99, 99, 2], ["tip", -9, 9, 2], ["w", -30, 30, 1], ["grabI", 0, 8, 0], ["bone", 0, 1.5, 2], ["bspin", -99, 99, 2], ["shifty", -3, 3, 2],
  ["crash", 0, 3, 2], ["air", 0, 60, 2], ["alt", -99, 999, 2], ["squash", 0, 3, 2], ["bang", 0, 3, 2], ["sink", -3, 3, 2], ["stride", -1e6, 1e6, 2], ["score", 0, 1e9, 0], ["left", -1e6, 1e7, 0]];
const F = ["grounded", "sw", "tuck", "grab", "duck", "didJump", "rail", "bar"];

/* --- somebody else on the hill --------------------------------------------------------------- */
let barGeo = null, barMat = null;
class Mate {
  constructor(game, m) {
    this.g = game; this.m = m; this.buf = []; this.off = null; this.jit = 0; this.delay = 0.12; this.st = game._newRider(); this.on = false; this.look = -1; this.kit = ""; this.sayT = 0; this.say = ""; this.lastAt = 0; this.got = 0; this.game = "";
    barGeo = barGeo || merge([box(0.03, 3.6, 0.03, 0, 2.55, 0, flat(new THREE.Color(0x2a3236))), box(0.9, 0.07, 0.07, 0, 0.78, 0, flat(new THREE.Color(0xb06a3a)))]);
    barMat = barMat || new THREE.MeshLambertMaterial({ vertexColors: true });
  }
  /* the body is only built once there is somewhere to put it */
  _build() {
    this.r = new Rider(this.g.scene, this.look); this.r.show(false);
    this.trail = new Trail(this.g.scene, 160); this.trail.gap = 1.5;
    this.bar = new THREE.Mesh(barGeo, barMat); this.bar.visible = false; this.g.scene.add(this.bar);
  }
  hear(a, id, now) {
    const s = {};
    if (!Array.isArray(a) || a.length !== WIRE.length) return;
    for (let i = 0; i < WIRE.length; i++) { const [k, lo, hi] = WIRE[i]; if (typeof a[i] !== "number" || !Number.isFinite(a[i])) return; s[k] = clamp(a[i], lo, hi); }
    if (id !== this.game) { this.game = id; this.buf.length = 0; this.off = null; if (this.trail) this.trail.clear(); }
    const last = this.buf[this.buf.length - 1];
    if (last && s.T <= last.T) { if (s.T < last.T - 5000) this.buf.length = 0; else return; }
    const o = s.T - now;
    if (this.off === null || o > this.off || Math.abs(o - this.off) > 1500) this.off = o; else this.off += (o - this.off) * 0.015;
    this.jit = Math.max(this.jit * 0.985, this.off - o);
    this.buf.push(s); if (this.buf.length > 40) this.buf.shift();
    this.lastAt = now; this.got++;
  }
  now() { return this.buf[this.buf.length - 1]; }
  update(dt, now, W, cain, mine) {
    this.sayT -= dt;
    const st = this.st, B = this.buf, live = B.length && this.game === mine && now - this.lastAt < 5000;
    this.on = !!live;
    if (!live) return this.hide();
    this.delay += (clamp(0.1 + (this.jit * 1.1) / 1000, 0.11, 0.45) - this.delay) * Math.min(1, dt * 2);
    const T = now + this.off - this.delay * 1000;
    let i = B.length - 1; while (i > 0 && B[i].T > T) i--;
    const a = B[i], b = B[i + 1] || a, k = b === a ? 0 : clamp((T - a.T) / (b.T - a.T), 0, 1), jump = Math.hypot(b.x - a.x, b.d - a.d) > 45, u = jump ? 1 : k, S = u > 0.5 ? b : a;
    for (const key of ["x", "d", "y", "v", "vy", "steer", "lay", "stand", "tip", "w", "bone", "bspin", "shifty", "crash", "air", "alt", "squash", "bang", "sink", "stride"]) st[key] = lerp(a[key], b[key], u);
    // turning round once is not the same as having turned back
    for (const key of ["spin", "flip"]) st[key] = Math.abs(b[key] - a[key]) > 2.6 ? S[key] : lerp(a[key], b[key], u);
    for (const key of ["th", "ph"]) st[key] = a[key] + near(a[key], b[key]) * u;
    if (b === a) { const e = Math.min(0.3, Math.max(0, (T - a.T) / 1000)); st.x += Math.sin(st.ph) * st.v * e; st.d += Math.cos(st.ph) * st.v * e; } // a gap in the news: they were going that way
    F.forEach((n, j) => (st[n] = !!(S.fl & (1 << j))));
    st.rot = S.fl & 256 ? "spin" : S.fl & 512 ? "flip" : null; st.spinDir = S.fl & 1024 ? -1 : 1; st.flipDir = S.fl & 2048 ? -1 : 1; st.tipDir = S.fl & 4096 ? -1 : 1; st.butter = S.fl & 8192 ? (S.fl & 16384 ? "tail" : "nose") : null; st.bar = st.bar ? 1 : 0;
    st.grabType = GK[S.grabI] || "indy"; this.place = S.ph0; this.bc = !!(S.fl & 32768); this.score = S.score; this.left = S.left; this.d0 = S.d;
    if (jump && this.trail) this.trail.clear();
    const g = this.g, me = g.st, far = (this.far = Math.hypot(st.x - me.x, st.d - me.d));
    if (this.place === 1 || far > 460 || (cain && !(st.x > 5 && st.d > 5 && st.x < W.w - 5 && st.d < W.l - 5))) return this.hide();
    if (!this.r) this._build();
    if (this.look !== this.m.me.l) { this.look = this.m.me.l; this.r.look(this.look); }
    const kit = (this.bc ? "p" : "") + (this.place === 4 ? "skin" : "ride"); if (kit !== this.kit) { this.kit = kit; this.r.gear(this.bc, this.place === 4 ? "skin" : "ride"); }
    const gy = W.heightAt(st.x, st.d), sn = Math.sin(st.ph), cs = Math.cos(st.ph), e = 1.5;
    st.nE = (W.heightAt(st.x + e, st.d) - W.heightAt(st.x - e, st.d)) / 3; st.nN = (W.heightAt(st.x, st.d + e) - W.heightAt(st.x, st.d - e)) / 3;
    st.slope = st.nE * sn + st.nN * cs; st.bank = st.nE * cs - st.nN * sn;
    if (st.grounded && !st.rail) st.y = gy; else st.y = Math.max(st.y, gy);
    if (!this.shown) { this.shown = true; this.r.show(true); }
    this.r.pose(st, dt, gy, Math.atan(st.slope));
    this.bar.visible = !!st.bar; if (st.bar) { this.bar.position.set(st.x + sn * 0.1, st.y, -(st.d + cs * 0.1)); this.bar.rotation.y = -st.ph; }
    const riding = this.place === 0 && st.grounded && st.crash <= 0 && !st.rail;
    this.trail.mesh.visible = true; this.trail.add(st.x, gy, -st.d, sn, -cs, riding, 0.18 + Math.abs(st.steer) * 0.16 + st.lay * 0.16);
    if (riding && st.v > 7 && far < 130 && !g.paused) {
      const c = Math.abs(st.steer), side = -Math.sign(st.steer || 1), n = (0.4 + st.v * 0.05 + c * 5 + st.lay * 7) * Math.min(3, dt * 60) * (cain ? W.powAt(st.x, st.d) : 0.5);
      (cain ? g.pow : g.spray).emit(st.x - sn * 0.95, st.y + 0.05, -st.d + cs * 0.95, cs * side * (1.5 + c * 4) + sn * st.v * 0.4, 1.6 + c * 2.4 + st.lay * 2, sn * side * (1.5 + c * 4) - cs * st.v * 0.4, (n + Math.random()) | 0, 2.6 + c * 2, 0.7 + 0.3 * c);
    }
  }
  hide() { if (this.shown) { this.shown = false; this.r.show(false); } if (this.bar) { this.bar.visible = false; this.trail.mesh.visible = false; } }
  gone() { if (!this.r) return; this.r.dispose(); this.g.scene.remove(this.bar, this.trail.mesh); this.trail.mesh.geometry.dispose(); this.trail.mesh.material.dispose(); }
}

export const CrewMode = {
  /* --- setting up --------------------------------------------------------------------------- */
  _crewInit() {
    const D = this.store.data, c = (this.crew = { mates: new Map(), game: null, wins: 0, set: { type: 0, where: [0, 0, 0, 0] }, hold: false, sendT: 0, hudT: 0, last: 0, i: 0 });
    D.look = num(D.look, 0, RIDERS.length - 1, 0) | 0; D.name = cleanName(D.name);
    this._look(D.look);
    c.net = new Net({
      me: () => this._crewMe(), change: () => this._crewDraw(),
      hello: (m, me) => { m.me = { n: cleanName(me.n) || "RIDER", l: num(me.l, 0, RIDERS.length - 1, 0) | 0, p: num(me.p, 0, 3, 0) | 0, w: num(me.w, 0, 999, 0) | 0, g: this._pickOk(me.g), live: this._gameOk(me.live) }; },
      join: (m) => { c.mates.set(m.id, new Mate(this, m)); this.sfx.hey(); if (this.state === "run") this.ui.toast(m.me.n + " IS IN", ""); },
      leave: (m, all) => { const q = c.mates.get(m.id); if (q) q.gone(); c.mates.delete(m.id); if (c.game) c.game.who.delete(m.id); if (!all && this.state === "run") this.ui.toast(m.me.n + " LEFT", ""); this._crewTick(); },
      host: (me) => { if (me && this.state === "run" && c.net.members.size) this.ui.toast("YOU PICK THE NEXT ONE", ""); },
      msg: (m, d) => this._crewHear(m, d),
    });
    this._crewBind();
    // a tab in the background still has to know when the race is over
    setInterval(() => { if (document.hidden) this._crewTick(); }, 1000);
    const code = cleanCode(this.params.get("crew"));
    if (code.length === 6) c.invite = code;
  },
  _look(i) { this.store.data.look = i; this.rider.look(i); this.cainW.meLook = RIDERS[i].look; const e = $("tLook"); if (e) e.textContent = RIDERS[i].n; },
  _nextLook(k) { this._look((this.store.data.look + k + RIDERS.length) % RIDERS.length); this.store.save(); this.sfx.ui(); this._crewDraw(); if (this.crew.net.in) this.crew.net.hi(); },
  _crewMe() {
    const c = this.crew, g = c.game, D = this.store.data;
    return { n: D.name || "RIDER", l: D.look, p: this.state === "run" ? (this.paused ? 2 : 1) : this.state === "over" ? 3 : 0, w: c.wins, g: [c.set.type, c.set.where[c.set.type]], live: g && !g.over && (this.state === "run" || this._crewBusy()) ? { id: g.id, type: g.type, where: g.where, seed: g.seed } : null };
  },
  _pickOk(a) { return Array.isArray(a) ? [num(a[0], 0, 3, 0) | 0, num(a[1], 0, 99, 0) | 0] : [0, 0]; },
  _gameOk(g) { return g && typeof g === "object" && /^[a-z0-9]{8}$/.test(g.id) ? { id: g.id, type: num(g.type, 0, 3, 0) | 0, where: num(g.where, 0, 99, 0) | 0, seed: num(g.seed, 0, 2147483647, 1) | 0 } : null; },
  _host() { const n = this.crew.net; return n.isHost ? null : n.members.get(n.hostId); },
  /* every run you can race, longest first, and the whole hill */
  _courses() {
    const c = this.crew, W = this.cainW;
    if (c.courses || !W.ready) return c.courses || [{ n: "TOP TO BOTTOM" }];
    const end = (p) => p[p.length - 1], L = W.inRuns.filter((r) => !r.park && r.n !== "Cat Track" && this._len(r.p) > 330).map((r) => ({ n: r.n.toUpperCase(), len: this._len(r.p), p: r.p }));
    const seen = {}; for (const r of L) { seen[r.n] = (seen[r.n] || 0) + 1; if (seen[r.n] > 1) r.n += " " + seen[r.n]; }
    L.sort((a, b) => b.len - a.len || (a.n < b.n ? -1 : 1));
    return (c.courses = [{ n: "TOP TO BOTTOM", p: [[1744, 2158], [1700, 2150], [640, 1326]], r: 34 }, ...L].map((q) => ({ n: q.n, s: q.p[0], th: Math.atan2(q.p[1][0] - q.p[0][0], q.p[1][1] - q.p[0][1]), f: end(q.p), fa: Math.atan2(end(q.p)[0] - q.p[q.p.length - 2][0], end(q.p)[1] - q.p[q.p.length - 2][1]), r: q.r || 18 })));
  },
  _len(p) { let m = 0; for (let i = 1; i < p.length; i++) m += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return m; },
  _whereN(t, w) { return t === 0 ? PLACE_N[w] || PLACE_N[0] : t === 1 ? (this._courses()[w] || this._courses()[0]).n : t === 2 ? (JAMS[w] || JAMS[0])[0] : "ENDLESS"; },
  _whereL(t) { return t === 0 ? 4 : t === 1 ? this._courses().length : t === 2 ? JAMS.length : 1; },

  /* --- the lobby ----------------------------------------------------------------------------- */
  _crewBind() {
    const c = this.crew, click = (id, f) => $(id).addEventListener("click", (e) => { this._gesture(); f(e); this.sfx.ui(); });
    const name = $("crName"), code = $("crCode");
    name.value = this.store.data.name;
    name.addEventListener("input", () => { const v = cleanName(name.value); if (name.value.toUpperCase().trimEnd() !== v) name.value = v; this.store.data.name = v; this.store.save(); });
    name.addEventListener("change", () => { name.value = this.store.data.name; });
    code.addEventListener("input", () => { code.value = cleanCode((code.value.match(/crew=([a-z0-9]{6})/i) || [0, code.value])[1]); });
    click("btnCrew", () => this._crewOpen()); click("btnLook", () => this._nextLook(1));
    click("crStart", () => this._crewJoin(newCode(), true)); click("crJoin", () => this._crewJoin(code.value, false));
    click("crLook", () => this._nextLook(1));
    click("crGame", () => this._crewStep(0, 1)); click("crWhere", () => this._crewStep(1, 1));
    click("crGo", () => this._crewStart()); click("rsGo", () => this._crewStart()); click("rsLobby", () => this.toTitle());
    click("crCopy", () => this._crewCopy()); click("crLeave", () => this._crewLeave());
  },
  _crewOpen() {
    if (this.state !== "title") return;
    const c = this.crew; if (c.invite) $("crCode").value = c.invite;
    this.ui.screen("crew"); this._crewDraw();
    const f = c.net.in ? $("crGo") : !this.store.data.name ? $("crName") : c.invite ? $("crJoin") : $("crStart"); f.focus({ preventScroll: true });
  },
  _crewJoin(code, creating) {
    const c = this.crew;
    if (c.net.state !== "off") return;
    if (!this.store.data.name) { c.net.error = "PUT A NAME IN FIRST"; this._crewDraw(); return $("crName").focus(); }
    code = cleanCode(code);
    if (code.length !== 6) { c.net.error = "THE CODE IS SIX LETTERS"; this._crewDraw(); return $("crCode").focus(); }
    c.wins = 0; c.game = null; c.invite = "";
    c.net.open(code, creating).then(() => { if (c.net.in && this.ui.screenName === "crew") $("crGo").focus({ preventScroll: true }); });
  },
  _crewLeave() {
    const c = this.crew, was = c.net.state !== "off";
    c.game = null; c.hold = false; c.net.error = ""; this._gate(null);
    if (was) c.net.close();
    $("crCode").value = "";
    if (!was) this.ui.screen("title"); else $("crStart").focus({ preventScroll: true });
  },
  _crewCopy() {
    const url = location.origin + location.pathname + "?crew=" + this.crew.net.code, b = $("crCopy"), done = (t) => { b.textContent = t; clearTimeout(this._cpT); this._cpT = setTimeout(() => (b.textContent = "COPY LINK"), 1800); };
    const by = navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject();
    by.then(() => done("COPIED"), () => { try { window.prompt("SEND THIS TO YOUR CREW", url); } catch (e) { done("USE THE CODE"); } });
  },
  _crewStep(row, k) {
    const c = this.crew, s = c.set, t = s.type;
    if (!c.net.isHost) return;
    if (row === 0) s.type = (t + k + 4) % 4; else { const n = this._whereL(t); s.where[t] = (s.where[t] + k + n) % n; }
    this._crewDraw(); c.net.hi();
  },
  _crewKey(e) {
    const scr = this.ui.screenName; if (scr !== "crew" && scr !== "res") return false;
    const el = document.activeElement, box = $(scr), typing = el && el.tagName === "INPUT" && el.type === "text", k = e.code;
    if (e.repeat && !typing) return true;
    if (typing && k !== "ArrowDown" && k !== "ArrowUp") { if (k === "Enter" || k === "NumpadEnter") { if (el.id === "crCode") $("crJoin").click(); else $(this.crew.invite || $("crCode").value ? "crJoin" : "crStart").focus(); } else if (k === "Escape") { el.blur(); if (this.crew.net.state === "off") this._crewLeave(); } return true; }
    const all = [...box.querySelectorAll("button, input")].filter((b) => !b.disabled && b.offsetParent), i = all.indexOf(el);
    if (k === "ArrowDown" || k === "ArrowUp" || k === "KeyS" || k === "KeyW") { e.preventDefault(); const n = all.length; all[(i < 0 ? 0 : i + (k === "ArrowDown" || k === "KeyS" ? 1 : n - 1)) % n].focus(); this.sfx.ui(); return true; }
    const d = k === "ArrowRight" || k === "KeyD" ? 1 : k === "ArrowLeft" || k === "KeyA" ? -1 : 0;
    if (d && el) { e.preventDefault(); if (el.id === "crLook") this._nextLook(d); else if (el.id === "crGame" || el.id === "crWhere") { this._crewStep(el.id === "crGame" ? 0 : 1, d); this.sfx.ui(); } return true; }
    if ((k === "Enter" || k === "NumpadEnter" || k === "Space") && !(el && el.tagName === "BUTTON" && box.contains(el))) { const g = box.querySelector(".btn-go:not(:disabled)"); e.preventDefault(); if (g && g.offsetParent) g.click(); return true; }
    if (k === "Escape" && scr === "crew" && this.crew.net.state === "off") this._crewLeave();
    if (k === "KeyQ" && scr === "res") this.toTitle();
    return !(k === "KeyM" || k === "KeyN");
  },
  _crewDraw() {
    const c = this.crew; if (!c || !c.net) return;
    const n = c.net, on = n.in, h = this._host(), D = this.store.data, put = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
    $("crOut").hidden = on; $("crIn").hidden = $("crList").hidden = !on; $("btnQuit").lastChild.textContent = on ? "CREW" : "MODES"; $("btnMenu").lastChild.textContent = on ? "CREW" : "MODES";
    $("crStart").disabled = $("crJoin").disabled = n.state === "opening";
    put("crMsg", n.status()); put("crLeaveT", on ? "LEAVE" : "BACK"); $("crLeave").classList.toggle("in", on);
    $("crLook").lastElementChild.textContent = RIDERS[D.look].n;
    if (!on) return;
    put("crCodeT", n.code);
    const [t, w] = h ? h.me.g : [c.set.type, c.set.where[c.set.type]], live = c.game && !c.game.over ? c.game : h && h.me.live;
    $("crGame").lastElementChild.textContent = GAMES[t].n; $("crWhere").lastElementChild.textContent = this._whereN(t, w);
    for (const id of ["crGame", "crWhere"]) $(id).disabled = !!h;
    const alone = !n.members.size;
    put("crTxt", alone ? "SEND THEM THE CODE OR THE LINK" : GAMES[t].t);
    const go = $("crGo"), join = live && live.type === 0;
    go.disabled = !!h && !join; put("crGoT", join && (h || this._crewBusy()) ? "JOIN THEM" : h ? (live ? "YOU'RE IN THE NEXT" : h.me.n + " IS PICKING") : "DROP IN");
    const L = $("crList"), rows = this._roster(); L.textContent = "";
    for (const r of rows) { const li = document.createElement("li"), i = document.createElement("i"), b = document.createElement("b"), s = document.createElement("span"); i.style.background = r.c; b.textContent = r.n; s.textContent = (r.w ? "W" + r.w + "  " : "") + (r.you ? "YOU" : ["LOBBY", "RIDING", "PAUSED", "DONE"][r.p]); li.append(i, b, s); L.appendChild(li); }
    if (this.ui.screenName === "res") this._resDraw();
  },
  /* is somebody out there already */
  _crewBusy() { for (const m of this.crew.net.members.values()) if (m.me.p === 1 || m.me.p === 2) return true; return false; },
  _roster() {
    const c = this.crew, n = c.net, L = [...n.members.values()].map((m) => ({ id: m.id, b: m.born, n: m.me.n, w: m.me.w, p: m.me.p })), D = this.store.data;
    L.push({ id: n.id, b: n.born, n: D.name || "RIDER", w: c.wins, p: 0, you: true });
    L.sort((a, b) => a.b - b.b || (a.id < b.id ? -1 : 1)); L.forEach((r, i) => (r.c = INK[i % INK.length]));
    return L;
  },

  /* --- getting going ----------------------------------------------------------------------------- */
  _crewStart() {
    const c = this.crew, n = c.net, h = this._host();
    if (!n.in) return;
    const live = c.game && !c.game.over ? c.game : h && h.me.live;
    if (live && live.type === 0 && (h || (this._crewBusy() && this._same(live)))) return this._crewGo(live, 0); // they are out there: catch up
    if (h) return;
    if (this.state === "over" && c.game && !c.game.over) return;
    const s = c.set, g = { id: Array.from({ length: 8 }, () => ((Math.random() * 36) | 0).toString(36)).join(""), type: s.type, where: s.where[s.type], seed: (Math.random() * 2147483647) | 0 };
    if (g.type !== 3 && !(g.type === 0 && g.where === 3) && !this.cainW.ready) { $("crTxt").textContent = "LOADING THE MOUNTAIN"; this._loadCain().then(() => { if (this.cainW.ready) this._crewStart(); }); return; }
    n.send({ k: "g", g, w: 3600 }); this._crewGo(g, 3600);
  },
  _same(g) { const s = this.crew.set; return g.type === s.type && g.where === s.where[s.type]; },
  _crewGo(g, wait) {
    const c = this.crew;
    c.game = { ...g, at: performance.now() + wait, done: new Map(), who: new Set([c.net.id, ...c.net.members.keys()]), over: false, first: 0, n: 4 };
    c.hold = g.type > 0; c.train = 0; c.fives = {}; c.hit = null;
    if (this.state === "run") { this.state = "over"; clearTimeout(this._overTimer); }
    this.startRun();
  },
  /* the mode the crew is on, or nothing when you are riding alone */
  _crewMode() { const g = this.crew && this.crew.net.in && this.crew.game; return !g ? null : g.type === 0 ? PLACES[g.where] || "day" : g.type === 3 ? "endless" : "day"; },
  _comp() { const c = this.crew, g = c && c.net.in && c.game; return g && g.type > 0 ? g : null; },
  /* everybody side by side at the top */
  _crewSpawn() {
    const c = this.crew, g = c.game, st = this.st, W = this.world, run = this.run;
    const ids = [...g.who].sort(), off = (ids.indexOf(c.net.id) - (ids.length - 1) / 2) * (this.cain ? 2.3 : 1.5);
    let x = st.x, d = st.d, th = st.th;
    this._gate(null);
    if (g.type === 1) { const q = this._courses()[g.where] || this._courses()[0]; [x, d] = q.s; th = q.th; g.course = q; this._gate(q); }
    if (g.type) run.dareT = 1e9; // luck stays out of it
    if (g.type === 2) { const p = (JAMS[g.where] || JAMS[0])[1] && W.inRuns.find((r) => r.park); if (p) { [x, d] = p.p[0]; th = Math.atan2(p.p[1][0] - x, p.p[1][1] - d); } }
    st.x = x + Math.cos(th) * off; st.d = d - Math.sin(th) * off; st.th = st.ph = th; st.y = W.heightAt(st.x, st.d); st.invuln = 0; run.boost = 0;
    this.cam.yaw = th; this.cam.y = st.y; this.trail.clear();
    if (this.cain) W.update(st.x, st.d, 12, this.t);
    if (c.hold) { st.v = 0; this.ui.pop(GAMES[g.type].n, "", this._whereN(g.type, g.where), "perfect"); }
    else if (c.net.members.size) this.ui.popNext("WITH THE CREW", "", "G  RIDE WITH THEM      1 2 3 4  SHOUT", "perfect");
  },
  /* something to ride under at the bottom */
  _gate(q) {
    if (this._gateG) { this.scene.remove(this._gateG); this._gateG = null; }
    if (!q) return;
    if (!this._gateGeo) {
      const P = [], C = (h) => flat(new THREE.Color(h));
      for (const s of [-1, 1]) P.push(box(0.35, 7, 0.35, s * 6.4, 3.5, 0, C(0xd9483a)), box(0.7, 0.6, 0.7, s * 6.4, 0.3, 0, C(0x2a3236)));
      for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) P.push(box(0.8, 0.55, 0.12, -6 + i * 0.8, 5.55 + j * 0.55, 0, C((i + j) % 2 ? 0x15191b : 0xf2f0e6)));
      this._gateGeo = merge(P);
    }
    const g = (this._gateG = new THREE.Mesh(this._gateGeo, new THREE.MeshLambertMaterial({ vertexColors: true }))), W = this.cainW;
    g.position.set(q.f[0], W.heightAt(q.f[0], q.f[1]) - 0.3, -q.f[1]); g.rotation.y = -q.fa; this.scene.add(g);
  },

  /* --- what comes over the radio -------------------------------------------------------------------- */
  _crewHear(m, d) {
    const c = this.crew, q = c.mates.get(m.id), now = performance.now(), g = c.game;
    if (!q) return;
    if (d.k === "s") { if (typeof d.g === "string") q.hear(d.s, d.g, now); }
    else if (d.k === "g") { const G = this._gameOk(d.g); if (G && m.id === c.net.hostId) this._crewGo(G, num(d.w, 0, 8000, 0)); }
    else if (d.k === "y") { if (now < (q.quiet || 0)) return; q.quiet = now + 700; q.say = SHOUTS[num(d.i, 0, 3, 0) | 0]; q.sayT = 2.2; if (this.state === "run") { this.sfx.hey(); if (!q.on || q.far > 200) this.ui.toast(m.me.n, q.say); } }
    else if (d.k === "t") {
      if (now < (q.quietT || 0) || typeof d.l !== "string" || !/^[A-Z0-9 +'.&-]{1,44}$/.test(d.l)) return;
      q.quietT = now + 350; const p = num(d.p, 0, 1e7, 0);
      q.say = d.l; q.sayT = 1.8;
      if (this.state === "run" && p >= 900 && q.game === (g && g.id)) this.ui.toast(m.me.n + "  " + (d.l.length > 24 ? d.l.slice(0, 24) : d.l), "+" + fmt(p));
    } else if (d.k === "f" && g && d.g === g.id && g.type && !g.done.has(m.id)) {
      g.done.set(m.id, { t: num(d.t, 0, 1e5, 0), s: num(d.s, 0, 1e9, 0), out: !!d.o }); if (!g.first) g.first = now;
      if (this.state === "run" && !g.over) this.ui.toast(g.type === 1 && !d.o ? m.me.n + " IS DOWN" : g.type === 3 ? m.me.n + " IS BURIED" : m.me.n + " IS DONE", g.type === 1 && !d.o ? time(num(d.t, 0, 1e5, 0)) : "");
      this._crewTick();
    }
  },
  _crewSay(i) { const c = this.crew, now = performance.now(); if (!c.net.members.size || now < (c.quiet || 0)) return; c.quiet = now + 900; c.net.send({ k: "y", i }); this.sfx.hey(); this._bubble(SHOUTS[i], this.st.x, this.st.y + 3, this.st.d, 1.2); this.bubs[this.bubs.length - 1].own = true; },
  _crewTrick(label, pts) {
    const c = this.crew; if (!c.net.members.size) return;
    c.net.send({ k: "t", l: String(label).toUpperCase().slice(0, 44), p: pts });
    if (c.game && c.game.type === 1) { this.run.boost = Math.min(2.8, (this.run.boost || 0) + 0.5 + pts / 1400); this.ui.toast("BOOST", ""); this.sfx.whoosh(); }
  },

  /* --- every frame --------------------------------------------------------------------------------------- */
  _crewFrame(dt) {
    const c = this.crew, n = c.net, now = performance.now(), g = c.game;
    if (!n.in) { if (c.hudOn) { c.hudOn = false; this.ui.crewHud(null); this.ui.tags([]); this.ui.dots = null; } return; }
    const st = this.st, run = this.run, W = this.world, riding = this.state === "run" && !!g;
    // three, two, one
    if (c.hold && riding) {
      const left = (g.at - now) / 1000, k = Math.ceil(left);
      if (left <= 0) {
        c.hold = false; st.v = 11; run.time = 0; run.avD = Math.min(run.avD, st.d - 130);
        const q = (c.upAt || 0) - g.at, hole = q > -140 && q < 260;
        this.ui.pop("GO", "", hole ? "HOLESHOT" : "", "perfect"); this.sfx.start(); if (hole) { st.v = 16; run.boost = 1; }
      } else if (k <= 3 && k !== g.n) { g.n = k; this.ui.pop(String(k), "", k === 3 ? "HIT W ON GO" : "", ""); this.sfx.tick(3 - k); }
    }
    if (riding && now - c.sendT > 1000 / HZ && n.members.size) { c.sendT = now; n.send({ k: "s", g: g.id, s: this._pack(now) }); }
    const at = []; for (const q of c.mates.values()) { q.update(dt, now, W, this.cain, this.attract || !g ? "" : g.id); if (q.on) at.push(q); }
    if (this.cain) this.cainW.crewIn = at.filter((q) => q.place === 1).map((q) => q.r ? RIDERS[q.look].look : RIDERS[q.m.me.l].look);
    if (riding && !this.paused) { if (g.type === 0) this._crewPay(dt, at); if (g.type === 1) this._draft(at); }
    this._crewTick();
    if (this.state !== "run") { this.ui.tags([]); return; }
    c.hudOn = true;
    const cols = {}; for (const r of this._rosterC(now)) cols[r.id] = r;
    // names over heads
    const tags = [];
    for (const q of at) {
      if (q.place === 1 || !q.shown) continue;
      const v = this._bv.set(q.st.x, q.st.y + 2.75 + 0.002 * q.far, -q.st.d).project(this.camera);
      if (v.z >= 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.1 || q.far > 330) continue;
      tags.push([q.m.me.n + (q.far > 40 ? "  " + Math.round(q.far / 10) * 10 + " M" : ""), q.sayT > 0 ? q.say : "", 50 + v.x * 47, clamp(50 - v.y * 47, 6, 92), cols[q.m.id] ? cols[q.m.id].c : "#fff"]);
    }
    this.ui.tags(tags);
    this.ui.dots = this.cain ? at.map((q) => [q.st.x, q.st.d, cols[q.m.id] ? cols[q.m.id].c : "#fff"]) : null;
    if ((c.hudT -= dt) <= 0) { c.hudT = 0.2; this._crewPanel(Object.values(cols), at, now); }
  },
  _rosterC(now) { const c = this.crew; if (!c.rc || now - c.rcT > 500) { c.rc = this._roster(); c.rcT = now; } return c.rc; },
  _pack(now) {
    const st = this.st, run = this.run, c = this.crew;
    let f = 0; F.forEach((n, j) => { if (st[n]) f |= 1 << j; });
    if (st.rot === "spin") f |= 256; if (st.rot === "flip") f |= 512; if (st.spinDir < 0) f |= 1024; if (st.flipDir < 0) f |= 2048; if (st.tipDir < 0) f |= 4096; if (st.butter) f |= 8192 | (st.butter === "tail" ? 16384 : 0); if (this.cain && this._bc()) f |= 32768;
    if (run.lift) f |= 128; else f &= ~128;
    const o = { T: now, ph0: !this.cain ? 0 : run.lift ? 3 : IN[run.phase] || 0, fl: f, grabI: Math.max(0, GK.indexOf(st.grabType)), score: run.score, left: this._left() };
    return WIRE.map(([k, lo, hi, p]) => { const v = k in o ? o[k] : +st[k] || 0, m = 10 ** p; return Math.round(clamp(v, lo, hi) * m) / m; });
  },
  /* metres to the finish, or metres ridden */
  _left() { const g = this.crew.game, st = this.st; return g && g.type === 1 && g.course ? Math.hypot(g.course.f[0] - st.x, g.course.f[1] - st.d) : st.d; },
  _crewPanel(rows, at, now) {
    const c = this.crew, g = c.game, n = c.net, run = this.run; if (!g || !n.members.size) return this.ui.crewHud(null);
    const by = {}; for (const q of at) by[q.m.id] = q;
    const L = rows.filter((r) => g.type === 0 || g.who.has(r.id)).map((r) => { const q = by[r.id], d = g.done.get(r.id); return { ...r, s: r.you ? run.score : q ? q.score : 0, left: r.you ? this._left() : q ? q.left : g.type === 1 ? 1e6 : 0, d, q }; });
    let head = "", sum = 0;
    if (g.type === 0) { for (const r of L) sum += r.s; head = "CREW  " + fmt(sum); L.sort((a, b) => b.s - a.s); for (const r of L) r.v = r.you || !r.q ? (r.you ? fmt(r.s) : "") : WHERE[r.q.place] || fmt(r.s); }
    if (g.type === 1) { head = "RACE  " + time(c.hold ? 0 : Math.max(0, (now - g.at) / 1000)).slice(0, -1); L.sort((a, b) => (a.d ? a.d.t : 1e6 + a.left) - (b.d ? b.d.t : 1e6 + b.left)); for (const r of L) r.v = r.d ? (r.d.out ? "OUT" : time(r.d.t)) : r.left < 1e6 ? fmt(Math.round(r.left / 10) * 10) + " M" : ""; }
    if (g.type === 2) { const t = clamp(JAM_T - (now - g.at) / 1000, 0, JAM_T); head = "JAM  " + Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0"); L.sort((a, b) => b.s - a.s); for (const r of L) r.v = fmt(r.s); }
    if (g.type === 3) { head = "STILL UP  " + L.filter((r) => !r.d).length + "/" + L.length; L.sort((a, b) => (b.d ? b.d.t : 1e6 + b.left) - (a.d ? a.d.t : 1e6 + a.left)); for (const r of L) r.v = r.d ? "BURIED" : fmt(r.left) + " M"; }
    const i = L.findIndex((r) => r.you), k = run.dare ? 3 : 4, top = L.slice(0, k); if (i >= k) top[k - 1] = L[i];
    if (g.type && !c.hold && i !== c.rank && c.rank !== undefined && now - g.at > 4000) { if (i === 0) { this.ui.toast("YOU'RE IN FRONT", ""); this.sfx.blip(6); } else if (c.rank === 0) this.ui.toast(L[0].n + " IS IN FRONT", ""); }
    c.rank = i;
    this.ui.crewHud(head, top.map((r) => [(g.type ? L.indexOf(r) + 1 + " " : "") + r.n, r.v, r.c, r.you]), g.type === 2 && JAM_T - (now - g.at) / 1000 < 11);
  },
  /* riding close enough to touch is worth something */
  _crewPay(dt, at) {
    const st = this.st, run = this.run, c = this.crew, up = !st.grounded && st.crash <= 0, ok = !this.cain || (run.phase === "ride" && !run.lift);
    const by = at.filter((q) => q.place === 0 && q.far < 17 && q.st.crash <= 0);
    if (ok && st.crash <= 0 && by.some((q) => q.st.v > 6) && st.v > 6) {
      c.train += dt; if (c.train > 3) { c.train = 0; c.cars = Math.min(12, (c.cars || 0) + 1); this._award(c.cars > 2 ? "PARTY TRAIN X" + c.cars : "PARTY TRAIN", 150 * by.length * c.cars, { small: true, link: true }); }
      c.apart = 0;
    } else if ((c.apart = (c.apart || 0) + dt) > 2) { c.train = 0; c.cars = 0; }
    // in the air at the same time
    if (up && st.air > 0.3) for (const q of at) if (!q.st.grounded && q.st.air > 0.25 && q.far < 24 && q.st.crash <= 0) (c.hit = c.hit || new Set()).add(q.m.me.n);
    if (st.crash > 0) c.hit = null;
    if (c.hit && st.grounded && ok) { const n = c.hit.size, who = [...c.hit].join(", "); c.hit = null; if (!((c.hitT || 0) > this.t)) { c.hitT = this.t + 4; this._award(n > 1 ? "WHOLE CREW HIT" : "DOUBLES", 900 * n, { quality: "WITH " + who, kind: "perfect", link: true }); this.sfx.crowd(0.7); } }
    // slow down next to somebody
    for (const q of by) if (q.far < 2.4 && st.grounded && q.st.grounded && st.v < 9 && q.st.v < 9 && !(c.fives[q.m.id] > this.t)) { c.fives[q.m.id] = this.t + 25; this._award("HIGH FIVE", 300, { small: true, link: true }); this._bubble("HIGH FIVE!", st.x, st.y + 2.9, st.d, 1.2); this.sfx.grab(); }
  },
  /* tucked in behind somebody there is no wind */
  _draft(at) {
    const st = this.st, run = this.run, s = Math.sin(st.ph), k = Math.cos(st.ph); let on = false;
    for (const q of at) { const dx = q.st.x - st.x, dd = q.st.d - st.d, a = dx * s + dd * k, b = Math.abs(dx * k - dd * s); if (a > 1.5 && a < 16 && b < 2.6 && q.st.v > 9 && q.place === 0) on = true; }
    run.draft = clamp((run.draft || 0) + (on ? 0.04 : -0.06), 0, 1);
    if (on && run.draft > 0.8 && !(run.draftCd > this.t)) { run.draftCd = this.t + 6; this.ui.toast("DRAFTING", ""); }
  },
  /* catch up with somebody, or in a jam, back to the top */
  _regroup() {
    const c = this.crew, g = c.game, run = this.run, st = this.st, W = this.world;
    if (!g || c.hold || st.crash > 0 || g.type === 1 || g.type === 3 || (this.cain && (run.lift || run.phase !== "ride")) || c.gT > this.t) return;
    if (g.type === 2) { c.gT = this.t + 1; this._endChain(false); if (this.cain) { this._tally(); run.runN = ""; } this._still(); this._crewSpawn(); st.v = 9; this.ui.flash(0.8, 400); this.sfx.whoosh(); return; }
    const L = [...c.mates.values()].filter((q) => q.on); if (!L.length) return void this.ui.toast("NOBODY OUT THERE YET", "");
    let q = null; for (let k = 0; k < L.length && !q; k++) { const p = L[(c.i + k) % L.length]; if (p.place === 0 && p.st.crash <= 0 && p.far > 25) { q = p; c.i = (c.i + k + 1) % L.length; } }
    if (!q) { const p = L.find((r) => r.place); return void this.ui.toast(p ? p.m.me.n + " IS " + WHERE[p.place] : "YOU'RE WITH THEM", ""); }
    const p = q.st, x = p.x - Math.sin(p.ph) * 6, d = p.d - Math.cos(p.ph) * 6;
    if (this.cain) {
      const out = !W.inside(x, d);
      if (out !== !W.inside(st.x, st.d)) { if (!out || !this._bc()) return void this.ui.toast(q.m.me.n + " IS ACROSS THE ROPE", ""); run.ducked = true; run.entry = x; }
      this._tally(); run.runN = ""; run.path = []; run.outT = 0;
    }
    c.gT = this.t + 3; this._endChain(false); this._still();
    st.x = x; st.d = d; st.th = st.ph = p.ph; st.v = Math.max(9, p.v); st.y = W.heightAt(x, d); st.invuln = 2.2;
    this.cam.yaw = p.ph; this.cam.y = st.y; this.trail.clear();
    if (this.cain) W.update(x, d, 12, this.t); else { run.avD = Math.max(run.avD, d - 125); W.update(d, 99); st.y = W.heightAt(x, d); }
    this.ui.flash(0.8, 400); this.sfx.whoosh(); this.ui.toast("WITH " + q.m.me.n, "");
  },
  _still() { Object.assign(this.st, { grounded: true, vy: 0, vyS: 0, spin: 0, flip: 0, rot: null, grab: false, butter: null, bspin: 0, rail: null, tip: 0, w: 0, fw: 0, cork: 0, corkN: 0, bone: 0, shifty: 0, lay: 0, air: 0, alt: 0, pre: 0, sink: 0, squash: 0, crash: 0 }); },

  /* --- who won ----------------------------------------------------------------------------------------------- */
  _crewTick() {
    const c = this.crew, g = this._comp(), now = performance.now(), me = c.net.id;
    if (!g || g.over || c.hold) return;
    // gone to look at something else: the others are not waiting all day
    c.away = document.hidden ? c.away || now : 0;
    if (c.away && now - c.away > 25000 && this.state === "run" && !g.done.has(me)) this._crewDone({ t: g.type === 1 ? 9.9e4 : g.type === 3 ? this.run.time : 0, s: this.run.score, out: g.type !== 2 });
    const st = this.st, el = (now - g.at) / 1000, mine = g.done.get(me);
    if (this.state === "run" && !mine) {
      if (g.type === 1 && g.course) {
        if (this._left() < g.course.r && st.crash <= 0 && st.grounded) this._crewDone({ t: el, s: this.run.score });
        else if (el > RACE_CAP || (g.first && now - g.first > LATE * 1000)) this._crewDone({ t: 9e4 + this._left(), s: 0, out: true });
      }
      // whatever you are in the middle of when the horn goes still counts, if you land it
      if (g.type === 2 && el >= JAM_T) { if (!g.horn) { g.horn = now; this.sfx.warn(); this.ui.toast(st.grounded ? "TIME" : "LAND IT", ""); } if (st.grounded || st.crash > 0 || now - g.horn > 4000 || document.hidden) { this._endChain(false); this._crewDone({ t: el, s: Math.round(this.run.score) }); } }
    } else if (!mine && this.state !== "run") { if (!this._waiting) this._crewDone({ t: g.type === 1 ? 9.9e4 : g.type === 3 ? 0 : el, s: g.type === 2 ? this.run.score : 0, out: true }); }
    const lost = g.type === 1 ? el > RACE_CAP + 6 || (g.first && now - g.first > (LATE + 6) * 1000) : g.type === 2 && el > JAM_T + 8;
    if ([...g.who].every((id) => g.done.has(id)) || lost) this._crewFinal();
  },
  _crewDone(r) {
    const c = this.crew, g = c.game; if (!g || g.done.has(c.net.id)) return;
    g.done.set(c.net.id, { t: r.t, s: Math.round(r.s || 0), out: !!r.out }); if (!g.first) g.first = performance.now();
    c.net.send({ k: "f", g: g.id, t: Math.round(r.t * 100) / 100, s: Math.round(r.s || 0), o: r.out ? 1 : 0 });
    if (this.state !== "run" && g.type !== 3) return;
    if (this.state === "run") { this.state = "over"; this.overT = 0; this.result = { good: true }; this._still(); this.st.v = 0; this.st.steer = 0; this.st.tuck = false; this.st.y = this.world.heightAt(this.st.x, this.st.d); }
    if (this.paused) { this.paused = false; this.ui.behind = null; }
    if (this.cain && this.run.phase === "lodge") { this.run.phase = "ride"; this.run.menu = null; this.run.lg = null; this.cainW.room.visible = this.cainW.nest.visible = false; }
    this.run.lift = null; this.ui.ff(false); this.ui.clearHud(); if (g.type !== 3) this.sfx.best();
    clearTimeout(this._overTimer); this._overTimer = setTimeout(() => { if (this.state === "over" && c.game === g) this._resShow(); }, g.type === 3 ? 700 : 350);
  },
  _rank() {
    const g = this.crew.game, t = g.type, L = this._roster().filter((r) => g.who.has(r.id)).map((r) => ({ ...r, d: g.done.get(r.id) }));
    const key = (r) => (!r.d ? 1e12 : t === 1 ? r.d.t : t === 2 ? -r.d.s : -r.d.t);
    return L.sort((a, b) => key(a) - key(b) || (b.d ? b.d.s : 0) - (a.d ? a.d.s : 0));
  },
  _crewFinal() {
    const c = this.crew, g = c.game; if (g.over) return;
    g.over = true; const L = this._rank(), w = L[0]; g.final = L;
    if (w && w.d && !w.d.out && L.length > 1 && w.you) { c.wins++; this.sfx.best(); }
    c.net.hi(); this._crewDraw();
  },
  _resShow() { this.ui.screen("res"); this._resDraw(); const b = $("rsGo"); if (!b.disabled) b.focus({ preventScroll: true }); },
  _resDraw() {
    const c = this.crew, g = c.game; if (!g) return;
    const L = g.final || this._rank(), h = this._host(), i = L.findIndex((r) => r.you), box = $("rsList"), solo = L.length < 2;
    $("rsHead").textContent = GAMES[g.type].n + (g.type === 3 ? "" : ": " + this._whereN(g.type, g.where));
    $("rsBig").textContent = !g.over ? "HANG ON" : solo ? "DONE" : i === 0 && L[0].d && !L[0].d.out ? "YOU WIN" : (ORD[i] || "") + " PLACE";
    box.textContent = "";
    L.forEach((r, k) => {
      const li = document.createElement("li"), a = document.createElement("i"), b = document.createElement("b"), s = document.createElement("span");
      a.style.background = r.c; b.textContent = k + 1 + "  " + r.n;
      s.textContent = !r.d ? "STILL OUT THERE" : r.d.out ? "DID NOT FINISH" : g.type === 1 ? time(r.d.t) + (k && L[0].d ? "   +" + (r.d.t - L[0].d.t).toFixed(2) : "") : g.type === 2 ? fmt(r.d.s) : time(r.d.t) + "   " + fmt(r.d.s);
      if (r.you) li.className = "now"; li.append(a, b, s); box.appendChild(li);
    });
    const go = $("rsGo"), was = go.disabled; go.disabled = !!h || !g.over; $("rsGoT").textContent = h ? h.me.n + " IS PICKING" : g.over ? "RUN IT BACK" : "STILL RIDING"; if (was && !go.disabled) go.focus({ preventScroll: true });
    $("rsLobbyT").textContent = h ? "CREW" : "CHANGE GAME";
  },
};
