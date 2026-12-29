/* Skating with other people: which room you are in, who else is there, and battles. Everything the game asks about friends goes
   through here. In a room you just skate together, for as long as you like; anyone can call a battle, and then it is two minutes
   on one clock for everybody, best score. */

import { RUN_SECONDS } from "./config.js";
import { Room, cleanCode, cleanName, goodCode, newCode } from "./net.js";
import { LINE_UP, NOTICE, ends, missed, over, pick, standings } from "./versus.js";
import { COLOURS, Mates } from "./mates.js";
import { pack } from "./motion.js";
import { streamBase } from "./music.js";
import { SPOTS } from "./places.js";
import { spawnAt } from "./map.js";
import { C, fmt } from "./ui.js";

const BIG = 3000; // combos worth telling people about
const where = typeof location === "undefined" ? null : location;

export class Friends {
  constructor(g) {
    this.g = g;
    this.room = new Room({ base: streamBase(where ? where.hostname : ""), say: (n, p, was) => this.heard(n, p, was) });
    this.mates = new Mates(g);
    this.invited = where ? cleanCode(new URLSearchParams(where.search).get("room")) : "";
    if (!goodCode(this.invited)) this.invited = "";
    this.reset();
  }

  reset() {
    this.vs = null; // the battle you are in, from the call until you leave the standings
    this.watch = null; // one that is on without you
    this.skip = null;
    this.stage = ""; // "" | called | lined | on | done
    this.wins = 0; this.best = 0; this.bangs = 0;
    this.sendT = this.scoreT = 0;
    this.table = null;
  }

  get on() { return this.room.on; }
  get code() { return this.room.code; }
  get link() { return (where && !/(pages\.dev|clubcopy\.shop)$/.test(where.hostname) ? where.origin : "https://www.clubcopy.ca") + "/skate?room=" + this.code; }
  /* On the line, waiting for the start. */
  get held() { return this.stage === "lined"; }
  /* In a battle whose clock is what matters, rather than your own. */
  get racing() { return !!this.vs && (this.stage === "lined" || this.stage === "on"); }
  get left() { const b = this.vs || this.watch; return b ? Math.max(0, Math.min(RUN_SECONDS, (ends(b) - this.room.now()) / 1000)) : 0; }

  /* ---------------- coming and going ---------------- */

  name() { const d = this.g.progress.d; if (!d.name) d.name = "RIDER " + (10 + Math.floor(Math.random() * 90)); return d.name; }
  rename(s) { this.g.progress.d.name = cleanName(s); }

  join(code) {
    const d = this.g.progress.d;
    d.name = cleanName(d.name).trim();
    this.name();
    this.g.progress.save();
    this.reset();
    this.room.join(code || newCode(), { n: d.name, d: d.deck, k: d.kit, a: 0 });
    this.path(this.code);
  }

  leave() {
    this.room.leave();
    this.mates.clear();
    this.reset();
    this.path("");
  }

  /* The address bar carries the room, so it can be shared from there and a reload finds the way back. */
  path(code) { this.invited = code; try { history.replaceState(null, "", where.pathname + (code ? "?room=" + code : "")); } catch (e) { /* not worth stopping for */ } }

  wear() { const d = this.g.progress.d; this.room.set({ d: d.deck, k: d.kit }); }

  /* Your phone's share sheet if it has one, the clipboard otherwise. */
  async share() {
    const { g } = this, url = this.link, say = (s) => { this.shared = { s, t: g.time }; g.tell(s.toLowerCase()); };
    if (g.input.touched && navigator.share) { try { await navigator.share({ title: "Shred or Die", text: "Skate with me", url }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(url); say("LINK COPIED"); return; } catch (e) { /* no permission: the old way */ }
    const t = document.createElement("textarea");
    t.value = url; t.style.cssText = "position:fixed;opacity:0"; document.body.append(t); t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { /* no */ }
    t.remove();
    say(ok ? "LINK COPIED" : "COPY THE ADDRESS BAR");
  }

  colour(id) { return COLOURS[Math.max(0, this.room.seats().indexOf(id)) % COLOURS.length]; }

  heard(what, p, was) {
    const { g } = this, hud = g.hud;
    if (what === "join") { hud.push("JOINED", p.info.n, this.colour(p.id)); g.sfx.play("ok", 0.8); g.tell(p.info.n + " joined"); }
    if (what === "leave" && was !== true) { hud.push("LEFT", p.info.n, C.grey); g.tell(p.info.n + " left"); }
    if (what === "info" && p.info.e && (!was.e || p.info.e.i > was.e.i) && p.info.e.p >= BIG && g.playing) { hud.push(p.info.n, "+" + fmt(p.info.e.p), this.colour(p.id)); g.sfx.play("note", 0.7, 1.5); }
    if (what === "state" && this.room.state === "full") { this.path(""); this.full = true; g.go("friends"); }
  }

  /* Your own big combos, for everyone else's feed. */
  bank(total) {
    this.best = Math.max(this.best, total);
    if (this.on && total >= BIG) this.room.set({ e: { i: ++this.bangs, p: total } });
  }

  /* ---------------- battles ---------------- */

  call() {
    if (!this.on) return;
    const now = this.room.now(), alone = !this.room.peers.size;
    if (alone && this.g.playing) this.g.hud.call("NOBODY ELSE HERE", "send someone the link", C.mist, 1.6);
    if (alone || this.current(now)) return this.g.sfx.play("back");
    this.adopt({ id: Math.random().toString(36).slice(2, 12).padEnd(6, "0"), at: Math.round(now + NOTICE), by: this.room.id });
  }

  /* The battle that is on or about to be, whoever called it. */
  current(now) { return pick([this.room.me && this.room.me.b, ...this.room.list.map((p) => p.info.b)], now); }

  adopt(b) {
    const { g } = this;
    this.vs = b; this.watch = null; this.stage = "called"; this.table = null; this.won = false; this.tick_ = 9;
    this.room.set({ b, s: 0, c: 0, f: 0 });
    g.sfx.play("horn", 0.5, 1.3);
    g.tell("Battle in six seconds");
  }

  /* Step out of a battle, or away from its results. */
  quit() {
    if (!this.vs) return;
    this.skip = this.vs.id;
    this.vs = null; this.stage = "";
    this.room.set({ b: null, s: 0, f: 0 });
  }

  /* Seen enough of the results. Your score stays in the record, so everyone else can go on reading them. */
  put() { this.vs = null; this.stage = ""; }

  who(id) { if (id === this.room.id) return this.g.progress.d.name; const p = this.room.peers.get(id); return p ? p.info.n : "SOMEONE"; }

  rules(now) {
    const { g } = this, b = this.current(now);
    if (b && (!this.vs || (b.id !== this.vs.id && (this.stage === "done" || this.stage === "called" || over(this.vs, now)))) && b.id !== this.skip) { if (!missed(b, now)) this.adopt(b); else this.watch = b; }
    if (this.watch && over(this.watch, now - 4000)) this.watch = null;
    const v = this.vs;
    if (!v) return;
    if (this.stage === "called" && now >= v.at - LINE_UP) { this.stage = "lined"; g.lineUp(this.line()); }
    if (this.stage === "lined") {
      const s = Math.ceil((v.at - now) / 1000);
      if (s > 0 && s < this.tick_) { this.tick_ = s; g.hud.call("" + s, "best score in two minutes", C.white, 0.95); g.sfx.play("tick", 1.4, 0.9); }
      if (now >= v.at) { this.stage = "on"; g.hud.call("GO", "", C.gold, 0.9); g.sfx.play("horn", 0.8, 1.5); }
    }
  }

  /* A place on the start line: side by side across the top of the Plaza. */
  line() {
    const n = this.room.seats(), i = n.indexOf(this.room.id), s = spawnAt(SPOTS[0]), k = (i - (n.length - 1) / 2) * 1.25;
    const x = s.p.x - s.f.z * k, z = s.p.z + s.f.x * k, h = this.g.park.col.ray(x, s.p.y + 1.2, z, 0, -1, 0, 2);
    if (h && Math.abs(h.y - s.p.y) < 0.3) s.p.set(x, h.y, z);
    return s;
  }

  /* Your run is over: tell everyone, and see who won. */
  done(score, best) {
    this.stage = "done";
    this.room.set({ s: score, c: best, f: 1 });
  }

  get riders() {
    const m = this.room.me, me = { id: this.room.id, name: m.n, battle: m.b, score: m.s, best: m.c, done: !!m.f, here: true, wins: this.wins, me: true, col: this.colour(this.room.id) };
    return [me, ...this.room.list.map((p) => ({ id: p.id, name: p.info.n, battle: p.info.b, score: p.info.s, best: p.info.c, done: !!p.info.f, here: true, wins: p.info.w, a: p.info.a, col: this.colour(p.id), linked: !!(p.link && p.link.open), sea: p.track.sea, seen: p.track.live }))];
  }

  /* ---------------- every frame ---------------- */

  tick(real, dt, paused) {
    const { room, g } = this;
    if (!this.on) return;
    const now = room.now(), skating = g.mode !== "demo", s = g.score;
    room.hidden = document.hidden;
    room.lobby = !skating;
    this.rules(now);
    room.set({ a: !skating ? 0 : paused || document.hidden ? 2 : 1 });
    /* Fifteen times a second while you move, and now and then while you do not. */
    this.sendT -= real;
    if (skating && this.sendT <= 0) {
      this.sendT = paused ? 0.5 : Math.max(0, this.sendT + 1 / 15);
      const f = g.ferry;
      room.motion(pack(g.sk, now, f.sailing ? (f.to === "island" ? 1 : 2) : 0, f.frac, paused));
    }
    this.scoreT -= real;
    if (this.scoreT <= 0 && g.playing) { this.scoreT = 0.6; if (this.stage === "on") room.set({ s: s.score, c: s.stats.bestCombo }); else if (!this.vs) room.set({ c: this.best }); }
    this.mates.update(dt || real, room);
    const b = this.vs || this.watch;
    this.table = b ? standings(b, this.riders, now) : null;
    if (this.stage === "done" && this.table && this.table.settled && !this.won) {
      const t = this.table.rows;
      this.won = true;
      if (t.length > 1 && t[0].id === room.id && !(t[1].place === 1)) { this.wins++; room.set({ w: this.wins }); g.kick(); g.sfx.play("goal"); } else g.sfx.play("bank");
      g.tell(t.length > 1 ? `Battle over. ${t.filter((r) => r.place === 1).map((r) => (r.me ? "You" : r.name)).join(" and ")} won. ${t.map((r) => `${r.place}: ${r.me ? "you" : r.name}, ${r.score}`).join(". ")}` : "Battle over.");
    }
  }

  /* Who you are chasing, or who is chasing you. */
  rival(score) {
    if (!this.racing || !this.table) return null;
    const o = this.table.rows.filter((r) => !r.me && !r.out);
    if (!o.length) return null;
    const up = o.filter((r) => r.score > score).pop();
    return up ? { name: up.name, score: up.score, col: up.col } : { name: o[0].name, score: Math.max(1, o[0].score), col: o[0].col, behind: true };
  }

  /* On top of whatever is showing: a battle has been called. */
  banner(ui) {
    if (this.stage !== "called") return;
    const s = Math.max(0, Math.ceil((this.vs.at - LINE_UP - this.room.now()) / 1000)), by = this.vs.by === this.room.id ? "you called it" : this.who(this.vs.by) + " called it", w = 232, x = Math.round(ui.W / 2 - w / 2), y = 60;
    ui.panel(x, y, w, 44, { col: C.rustD, a: 0.97 }); ui.rect(x, y, 4, 44, C.gold);
    ui.text("BATTLE", x + 14, y + 27, { face: "big", size: 24 }); ui.text(by, x + 15, y + 38, { size: 9, col: C.paper, shadow: 0 });
    ui.text("lining up", x + w - 46, y + 25, { size: 9, align: "right", col: C.paper }); ui.text("" + Math.max(1, s), x + w - 14, y + 33, { face: "big", size: 30, align: "right", col: C.gold });
  }

  /* Down the right-hand side: everyone here, best first. Returns where it ends. */
  roster(ui, right, y) {
    const { g } = this, battle = !!this.table, rows = battle ? this.table.rows : this.riders.sort((a, b) => (b.me ? this.best : b.best) - (a.me ? this.best : a.best)), w = g.input.touched ? 114 : 138, x = right - w;
    if (rows.length < 2 && !battle) return y;
    ui.text(battle ? (this.watch && !this.vs ? "BATTLE ON, YOU'RE IN THE NEXT" : "") : "BEST COMBO", right - 1, y, { size: 8, align: "right", col: C.mist, out: C.ink, outW: 3 });
    y += battle && !(this.watch && !this.vs) ? -7 : 4;
    rows.forEach((r, i) => {
      const yy = y + i * 14, sc = battle ? (r.me && this.racing ? g.score.score : r.score) : r.me ? this.best : r.best, dim = r.out || (!r.me && !r.a);
      ui.rect(x, yy, w, 13, r.me ? C.aquaD : C.ink, r.me ? 0.92 : 0.8); ui.rect(x, yy, 3, 13, dim ? C.grey : r.col);
      ui.text(battle ? r.place + ". " + r.name : r.name, x + 8, yy + 10, { size: 9, col: dim ? C.grey : C.white, shadow: 0, max: w - 57 });
      ui.text(r.sea && !battle ? "at sea" : r.out ? "gone" : sc || battle ? fmt(sc) : r.me || r.a ? "" : "lobby", right - 4, yy + 10, { size: 9, align: "right", col: battle && r.place === 1 && !dim ? C.gold : C.paper, shadow: 0 });
    });
    return y + rows.length * 14 + 4;
  }
}

