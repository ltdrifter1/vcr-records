/* A room of up to six riders. Browsers talk straight to each other; /api/skate-room only introduces them, tells the time, and
   carries a slower copy of everything for any pair that cannot connect directly. No accounts, nothing kept: a room is gone
   twenty seconds after the last rider leaves it.

   Everybody owns one record and only ever writes their own. Whatever arrives was written by somebody else's computer, so it is
   checked and trimmed here before any of it is used. No DOM: runs in Node with a stand-in for fetch. */

import { Track, valid } from "./motion.js";
import { sane } from "./versus.js";
import { DECKS, KITS } from "./wardrobe.js";

export const MAX = 6;
const LETTERS = "BCDFGHJKLMNPQRSTVWXZ"; // no vowels, so no words, and nothing that reads as a number
const ICE = [{ urls: "stun:stun.cloudflare.com:3478" }];
const BEAT = 1000, SILENT = 6000, FETCH_MS = 7000, KEEP = 6000;

const random = (n, from) => { const b = new Uint32Array(n); globalThis.crypto.getRandomValues(b); return [...b].map((v) => from[v % from.length]).join(""); };
export const newCode = () => random(5, LETTERS);
export const cleanCode = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
export const goodCode = (s) => /^[A-Z0-9]{4,8}$/.test(s);
export const cleanName = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9 .'!?&-]/g, "").replace(/ +/g, " ").slice(0, 10);

const num = (v, a, b, d = 0) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
const known = (list, id) => (list.some((k) => k.id === id) ? id : list[0].id);

/* What the rest of the game gets to see of another rider. */
export function clean(r) {
  if (!r || typeof r !== "object" || !Number.isInteger(r.r)) return null;
  const e = r.e && Number.isInteger(r.e.i) ? { i: r.e.i, p: Math.round(num(r.e.p, 0, 1e8)) } : null;
  return {
    r: r.r, n: cleanName(r.n).trim() || "RIDER", d: known(DECKS, r.d), k: known(KITS, r.k), j: num(r.j, 0, 1e14),
    a: num(r.a, 0, 2) | 0, // 0 in the lobby, 1 skating, 2 paused or gone from the window
    b: sane(r.b) ? { id: r.b.id, at: r.b.at, by: String(r.b.by || "").slice(0, 24) } : null,
    s: Math.round(num(r.s, 0, 1e9)), c: Math.round(num(r.c, 0, 1e9)), f: r.f ? 1 : 0, w: num(r.w, 0, 99) | 0, e,
  };
}

export class Room {
  /* say(name, peer, was): "join", "leave", "info", "state". */
  constructor(o = {}) {
    this.url = (o.base || "") + "/api/skate-room";
    this.fetch = o.fetch || ((u, q) => globalThis.fetch(u, q));
    this.RTC = o.RTC === undefined ? globalThis.RTCPeerConnection : o.RTC;
    this.clock = o.clock || (() => performance.now());
    this.say = o.say || (() => {});
    this.epoch = Date.now() - this.clock(); // until the server says otherwise, trust this computer
    this.peers = new Map();
    this.state = "off"; // off | joining | in | full | lost
    this.code = "";
    this.id = "";
    this.lobby = true; // somebody is looking at the list, so keep it fresh
    this.hidden = false;
  }

  get on() { return this.state === "in" || this.state === "joining" || this.state === "lost"; }
  get list() { return [...this.peers.values()]; }

  /* Milliseconds on the clock everyone shares. */
  now() { return this.epoch + this.clock(); }

  join(code, me) {
    this.leave();
    this.code = code;
    this.id = random(16, "abcdefghijklmnopqrstuvwxyz0123456789");
    this.me = { n: "RIDER", a: 0, b: null, s: 0, c: 0, f: 0, w: 0, e: null, ...me, j: 0, r: 1 };
    this.sig = {};
    this.rows = [];
    this.trips = [];
    this.gen = Date.now() % 1e9;
    this.sentR = 0; this.sentAt = -1e9; this.beatAt = 0;
    this.due = 0; this.busy = false; this.fails = 0; this.lone = this.clock();
    this.store = "";
    this.set_("joining");
    this.timer = setInterval(() => this.pump(), 200);
    if (this.timer.unref) this.timer.unref();
    this.pump();
  }

  leave() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.on && this.id) {
      for (const p of this.peers.values()) { this.tell(p, { bye: 1 }); }
      const bye = JSON.stringify({ room: this.code, id: this.id, bye: 1 });
      try { if (!(globalThis.navigator && navigator.sendBeacon && navigator.sendBeacon(this.url, bye))) this.post(bye).catch(() => {}); } catch (e) { /* they will notice in twenty seconds */ }
    }
    for (const p of [...this.peers.values()]) this.drop(p, true);
    this.id = this.code = "";
    this.set_("off");
  }

  set_(s) { if (this.state !== s) { this.state = s; this.say("state"); } }

  /* Change something about yourself. Everyone hears within a moment. */
  set(o) {
    if (!this.on) return;
    let was = false;
    for (const k in o) if (JSON.stringify(this.me[k]) !== JSON.stringify(o[k])) { this.me[k] = o[k]; was = true; }
    if (!was) return;
    this.me.r++;
    this.beatAt = 0;
  }

  /* One row from motion.js. */
  motion(row) {
    if (!this.on) return;
    const q = this.rows;
    q.push(row);
    while (q.length > 40) q.shift();
    const m = JSON.stringify({ m: q.slice(-3) }); // the last few again, in case one went missing
    for (const p of this.peers.values()) if (p.link && p.link.open) this.send(p, m);
  }

  /* ---------------- five times a second ---------------- */

  pump() {
    const t = this.clock();
    for (const p of this.peers.values()) this.mind(p, t);
    if (t - this.beatAt >= BEAT) {
      this.beatAt = t;
      const i = JSON.stringify({ i: this.me });
      for (const p of this.peers.values()) if (p.link && p.link.open) this.send(p, i);
    }
    const slow = this.list.some((p) => !(p.link && p.link.open)), fresh = this.me.r !== this.sentR;
    /* How soon to ask again: often while links are being made or cannot be, seldom once everyone is connected. */
    if (!this.busy && (t >= this.due || (fresh && slow && t >= this.due - 500))) this.poll(slow);
  }

  wait(slow) {
    if (this.fails) return Math.min(8000, 700 * 2 ** this.fails);
    if (this.hidden) return 5000;
    if (!this.peers.size) return this.clock() - this.lone > 3e5 ? 6000 : this.lobby ? 1400 : 2500;
    if (slow) return this.me.a || this.list.some((p) => p.info.a) ? 750 : 1100;
    return this.peers.size + 1 >= MAX ? 9000 : this.lobby ? 3000 : 5000;
  }

  async post(body) {
    const ac = typeof AbortController === "undefined" ? null : new AbortController(), k = ac && setTimeout(() => ac.abort(), FETCH_MS);
    /* Plain text keeps it a simple request, so copies of the site on other hosts need no preflight. */
    try { return await this.fetch(this.url, { method: "POST", headers: { "content-type": "text/plain" }, body, signal: ac ? ac.signal : undefined }); } finally { clearTimeout(k); }
  }

  async poll(slow) {
    this.busy = true;
    const t0 = this.clock(), id = this.id, q = { room: this.code, id }, r = this.me.r;
    if (r !== this.sentR || slow || t0 - this.sentAt > KEEP) {
      const last = this.rows.length ? this.rows[this.rows.length - 1][0] : 0;
      q.rec = { ...this.me, sig: this.sig };
      if (slow && last) q.rec.m = this.rows.filter((s, i) => last - s[0] < 2600 && (this.rows.length - 1 - i) % 2 === 0);
    }
    let ok = false;
    try {
      const res = await this.post(JSON.stringify(q)), t1 = this.clock();
      if (this.id !== id) return;
      if (res.status === 409) { this.leave(); this.set_("full"); return; }
      if (!res.ok) throw new Error("room " + res.status);
      const o = await res.json();
      if (this.id !== id) return;
      this.time(o.now, t0, t1);
      if (o.again) { this.sentR = 0; this.sentAt = -1e9; this.due = this.clock(); this.fails = 0; ok = true; return; }
      if (q.rec) { this.sentR = r; this.sentAt = t0; }
      this.store = o.store || "";
      if (!this.me.j) { this.me.j = Math.round(this.now()); this.me.r++; }
      this.read(o.all || {});
      this.fails = 0;
      ok = true;
      this.set_("in");
    } catch (e) {
      if (this.id !== id) return;
      this.fails++;
      if (this.fails >= 3 && !this.list.some((p) => p.link && p.link.open)) this.set_("lost");
    } finally {
      if (this.id === id) {
        this.busy = false;
        const again = ok && this.sentR === 0;
        this.due = again ? 0 : t0 + this.wait(this.list.some((p) => !(p.link && p.link.open)));
      }
    }
  }

  /* The quickest answer of the last few gives the best idea of the time. */
  time(now, t0, t1) {
    if (!Number.isFinite(now)) return;
    this.trips.push([t1 - t0, now - (t0 + t1) / 2]);
    if (this.trips.length > 12) this.trips.shift();
    this.epoch = this.trips.reduce((a, b) => (b[0] < a[0] ? b : a))[1];
  }

  /* ---------------- other riders ---------------- */

  read(all) {
    for (const id in all) {
      if (!/^[a-z0-9]{8,24}$/.test(id) || id === this.id) continue;
      const rec = all[id], info = clean(rec);
      if (!info) continue;
      let p = this.peers.get(id);
      if (!p) { if (this.peers.size >= MAX - 1) continue; p = this.meet(id, info); }
      p.missing = 0;
      this.hear(p, info);
      if (Array.isArray(rec.m) && !(p.link && p.link.open)) p.track.add(rec.m.slice(-40), this.now());
      const s = rec.sig && typeof rec.sig === "object" ? rec.sig[this.id] : null;
      if (s && Number.isInteger(s.g)) this.signal(p, s);
    }
    /* Copies of the room can lag a little, so somebody has to be missing a few times running before they are gone. */
    for (const p of this.peers.values()) if (!all[p.id] && !(p.link && p.link.open) && ++p.missing >= 3) this.drop(p);
  }

  meet(id, info) {
    const p = { id, info, track: new Track(), link: null, missing: 0, tries: 0, next: 0 };
    this.peers.set(id, p);
    this.lone = this.clock();
    this.say("join", p);
    return p;
  }

  hear(p, info) {
    if (info.r <= p.info.r) return;
    const was = p.info;
    p.info = info;
    this.say("info", p, was);
  }

  drop(p, quiet) {
    if (!this.peers.delete(p.id)) return;
    this.cut(p);
    delete this.sig[p.id];
    this.lone = this.clock();
    this.say("leave", p, quiet);
  }

  /* ---------------- direct links ---------------- */

  /* Of any two, the one whose id sorts first makes the offer, so they never both do. */
  mind(p, t) {
    if (!this.RTC) return;
    const l = p.link, mine = this.id < p.id;
    if (!l) { if (mine && t >= p.next) this.offer(p); return; }
    if (l.open ? t - l.heard > SILENT : t - l.born > (mine ? 13000 : 20000)) this.cut(p, t);
  }

  cut(p, t = this.clock()) {
    const l = p.link;
    p.link = null;
    if (!l) return;
    delete this.sig[p.id];
    if (l.open) p.tries = 0;
    p.next = t + [500, 4000, 15000, 40000][Math.min(p.tries++, 3)];
    try { l.pc.close(); } catch (e) { /* already gone */ }
    this.due = Math.min(this.due, t + 300);
  }

  wire(p, gen) {
    this.cut(p);
    const pc = new this.RTC({ iceServers: ICE }), ch = pc.createDataChannel("skate", { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    const l = (p.link = { pc, ch, gen, open: false, born: this.clock(), heard: 0 });
    ch.onopen = () => { if (p.link !== l) return; l.open = true; l.heard = this.clock(); p.tries = 0; delete this.sig[p.id]; this.send(p, JSON.stringify({ i: this.me })); };
    ch.onmessage = (e) => { if (p.link === l) { l.heard = this.clock(); this.take(p, e.data); } };
    ch.onclose = () => { if (p.link === l) this.cut(p); };
    pc.onconnectionstatechange = () => { if (p.link === l && (pc.connectionState === "failed" || pc.connectionState === "closed")) this.cut(p); };
    return l;
  }

  /* Wait for the list of ways in, so one message says it all. */
  gathered(pc) {
    return new Promise((done) => {
      if (pc.iceGatheringState === "complete") return done();
      const k = setTimeout(done, 1800);
      pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(k); done(); } });
    });
  }

  async offer(p) {
    const gen = ++this.gen;
    let l;
    try {
      l = this.wire(p, gen);
      await l.pc.setLocalDescription(await l.pc.createOffer());
      await this.gathered(l.pc);
      if (p.link !== l || l.open) return;
      this.sig[p.id] = { g: gen, o: l.pc.localDescription.sdp };
      this.me.r++;
      this.due = 0;
    } catch (e) { if (l && p.link === l) this.cut(p); else if (!l) p.next = this.clock() + 40000; }
  }

  async signal(p, s) {
    const mine = this.id < p.id, l = p.link;
    if (!this.RTC) return;
    try {
      if (mine) {
        if (!l || l.gen !== s.g || l.answered || typeof s.a !== "string" || s.a.length > 6000) return;
        l.answered = true;
        await l.pc.setRemoteDescription({ type: "answer", sdp: s.a });
        return;
      }
      if ((l && l.gen === s.g) || p.done === s.g || typeof s.o !== "string" || s.o.length > 6000) return;
      p.done = s.g;
      const n = this.wire(p, s.g);
      await n.pc.setRemoteDescription({ type: "offer", sdp: s.o });
      await n.pc.setLocalDescription(await n.pc.createAnswer());
      await this.gathered(n.pc);
      if (p.link !== n) return;
      this.sig[p.id] = { g: s.g, a: n.pc.localDescription.sdp };
      this.me.r++;
      this.due = 0;
    } catch (e) { if (p.link && p.link.gen === s.g) this.cut(p); }
  }

  tell(p, o) { if (p.link && p.link.open) this.send(p, JSON.stringify(o)); }

  /* If a line is backed up, skip this one: the next says more. */
  send(p, s) { const { ch } = p.link; try { if (ch.readyState === "open" && ch.bufferedAmount < 30000) ch.send(s); } catch (e) { this.cut(p); } }

  take(p, s) {
    if (typeof s !== "string" || s.length > 9000) return;
    let o;
    try { o = JSON.parse(s); } catch (e) { return; }
    if (!o || typeof o !== "object") return;
    if (o.bye) return this.drop(p);
    if (Array.isArray(o.m)) p.track.add(o.m.slice(0, 8).filter(valid), this.now());
    if (o.i) { const info = clean(o.i); if (info) this.hear(p, info); }
  }

  /* Everyone in the order they turned up, you included: decides who is which colour. */
  seats() { return [{ id: this.id, j: this.me.j || Infinity }, ...this.list.map((p) => ({ id: p.id, j: p.info.j || Infinity }))].sort((a, b) => a.j - b.j || (a.id < b.id ? -1 : 1)).map((s) => s.id); }
}
