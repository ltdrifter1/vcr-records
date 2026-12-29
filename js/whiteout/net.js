/* WHITEOUT — the radio. A crew is up to eight browsers talking straight to each other (WebRTC),
   introduced by a six letter code. Nothing about the game goes through a server of ours: public
   Nostr relays pass the first encrypted hello along, then they are out of it.
   Two riders whose networks will not let them connect are passed along by anyone who can hear
   both. Everything that arrives came from somebody else's machine, so all of it is checked. */
const APP = "clubcopy-whiteout", V = 1;
export const MAX_CREW = 8;
const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), (v) => ABC[v % ABC.length]).join("");
export const cleanCode = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
export const cleanName = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9 ]/g, "").replace(/ +/g, " ").trim().slice(0, 10);
export const num = (v, a, b, d = 0) => (typeof v === "number" && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const ID = /^[a-z0-9]{10}$/;
const newId = () => Array.from(crypto.getRandomValues(new Uint32Array(10)), (v) => (v % 36).toString(36)).join("");
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

export class Net {
  /* on: {join(m), leave(m), msg(m, data), change(), note(text)} */
  constructor(on) {
    this.on = on; this.code = ""; this.room = null; this.state = "off"; this.members = new Map();
    this.id = newId(); this.hostId = this.id; this.born = 0; this.seq = 0;
    window.addEventListener("pagehide", () => { if (this.room) { this.send({ k: "bye" }); this.room.leave().catch(() => {}); } });
  }
  get in() { return this.state === "in" || this.state === "looking"; }
  get isHost() { return this.hostId === this.id; }

  async open(code, creating) {
    await this.close();
    const turn = (this.turn = {}); // anything still on its way from an older crew is ignored
    this.state = "opening"; this.code = code; this.error = ""; this.on.change();
    try {
      this.lib = this.lib || (await import("../vendor/trystero.min.js"));
      if (turn !== this.turn) return;
      if (!window.RTCPeerConnection || !crypto.subtle) throw new Error("no webrtc");
      const relay = LOCAL && new URLSearchParams(location.search).get("relay");
      this.room = this.lib.joinRoom({ appId: APP, password: "whiteout " + code, identity: "none", maxUsers: MAX_CREW, relayConfig: relay ? { urls: [relay] } : { redundancy: 7, warnOnRelayFailure: false } }, "crew-" + code);
    } catch (e) {
      if (turn !== this.turn) return;
      this.state = "off"; this.room = null; this.error = this.lib ? "THIS BROWSER WON'T DO MULTIPLAYER" : "COULD NOT LOAD. TRY AGAIN"; this.on.change();
      return;
    }
    // whoever started it has been here longest. Everybody else lines up behind the ones they meet
    this.id = newId(); this.born = creating ? Date.now() : 1e14 + Date.now(); this.hostId = this.id; this.at = performance.now(); this.met = 0; this.seq = 0; this.blocked = 0; this.old = "";
    this.peers = new Map(); // connection -> member id, once they have said who they are
    this.state = creating ? "in" : "looking";
    const room = this.room, act = (this.act = room.makeAction("m"));
    act.onMessage((d, c) => { if (turn === this.turn) this._in(d, c.peerId); });
    room.onPeerJoin((c) => { if (turn === this.turn) { this.peers.set(c.peerId, ""); this.hi(); } });
    room.onPeerLeave((c) => {
      if (turn !== this.turn) return;
      const id = this.peers.get(c.peerId); this.peers.delete(c.peerId);
      const m = id && this.members.get(id); if (m && m.via === c.peerId) { m.via = ""; if (performance.now() - m.fwd > 3000) this._drop(m); }
    });
    room.onError((e) => {
      if (turn !== this.turn) return;
      if (e.code === "room-full") { if (this.state === "looking") { this.close(); this.error = "THAT CREW IS FULL"; this.on.change(); } }
      else if (e.code === "peer-connect-failed" || e.code === "handshake-failed") { this.blocked = performance.now(); this.on.change(); }
    });
    clearInterval(this.beat); this.beat = setInterval(() => this._beat(), 1000);
    this.on.change();
  }
  async close() {
    this.turn = null; clearInterval(this.beat);
    const r = this.room, was = [...this.members.values()];
    if (r) this.send({ k: "bye" });
    this.room = null; this.members.clear(); this.state = "off"; this.code = ""; this.hostId = this.id;
    for (const m of was) this.on.leave(m, true);
    this.on.change();
    // the library wants the old room finished before a new one starts
    if (r) this.closing = new Promise((k) => setTimeout(k, 60)).then(() => r.leave()).catch(() => {});
    await this.closing;
  }
  /* how it is going, in words */
  status() {
    const t = (performance.now() - (this.at || 0)) / 1000;
    if (this.error) return this.error;
    if (this.state === "opening") return "TUNING IN";
    if (!this.in) return "";
    if (this.old) return this.old;
    if (!this.members.size) {
      let up = true;
      try { const s = Object.values(this.lib.getRelaySockets()); up = s.some((q) => q && q.readyState === 1); } catch (e) { /* say nothing about it */ }
      if (!up && t > 9) return "CAN'T REACH THE RADIO. CHECK YOUR CONNECTION";
      if (this.blocked && performance.now() - this.blocked < 60000) return "FOUND THEM, BUT A NETWORK IS BLOCKING IT";
      if (this.state === "looking") return t < 14 ? "LOOKING FOR THEM" : "NOBODY THERE YET. CHECK THE CODE";
      return "";
    }
    return this.blocked && performance.now() - this.blocked < 12000 ? "SOMEBODY COULDN'T CONNECT. NETWORK IN THE WAY" : "";
  }

  /* --- out ---------------------------------------------------------------------------------- */
  send(d, to) {
    if (!this.room || !this.act) return;
    d.f = this.id; d.n = ++this.seq;
    try { this.act.send(d, to ? { target: to } : undefined).catch(() => {}); } catch (e) { /* nobody on the line */ }
  }
  hi() { this.send({ k: "hi", v: V, b: this.born, h: this.hostId, d: [...this.peers.values()].filter(Boolean), me: this.on.me() }); }
  _beat() {
    this.hi();
    const now = performance.now();
    for (const m of this.members.values()) if (now - m.seen > (m.via ? 9000 : 6000)) this._drop(m);
    if (this.members.size === 0 || this.blocked) this.on.change();
  }

  /* --- in ----------------------------------------------------------------------------------- */
  _in(d, peer) {
    if (!d || typeof d !== "object" || !ID.test(d.f) || d.f === this.id || typeof d.k !== "string" || !Number.isSafeInteger(d.n)) return;
    const direct = !d.x, known = this.peers.get(peer);
    if (direct) { if (known && known !== d.f) return; if (d.k === "hi" && !known) this.peers.set(peer, d.f); }
    let m = this.members.get(d.f);
    if (d.k === "hi") {
      if (d.v !== V) { const n = cleanName(d.me && d.me.n) || "SOMEBODY"; this.old = d.v > V ? "NEW VERSION OUT. RELOAD THE PAGE" : n + " NEEDS TO RELOAD THE PAGE"; this.on.change(); return; }
      if (!m) {
        if (this.members.size >= MAX_CREW - 1) return;
        m = { id: d.f, last: 0, seen: 0, fwd: 0, via: "", direct: [], me: {} };
      }
    }
    if (!m || d.n <= m.last) return; // the same thing by two roads
    m.last = d.n; m.seen = performance.now();
    if (direct) m.via = peer; else m.fwd = m.seen;
    if (direct && this.members.size > 1) this._pass(d, m, peer);
    if (d.k === "bye") { this.members.set(m.id, m); return this._drop(m); }
    if (d.k !== "hi") { if (this.members.has(m.id)) this.on.msg(m, d); return; }
    const was = this.members.has(m.id), b = num(d.b, 0, 1e15, 9e14), h = ID.test(d.h) ? d.h : "";
    m.born = b; m.direct = Array.isArray(d.d) ? d.d.filter((q) => ID.test(q)).slice(0, MAX_CREW) : [];
    this.members.set(m.id, m);
    this.on.hello(m, d.me && typeof d.me === "object" ? d.me : {});
    if (!was) {
      if (!this.met) this.met = m.seen;
      this.state = "in";
      this.on.join(m); this.hi();
    }
    // still arriving: take a place behind everybody already here, and their word for who is running it
    if (m.seen - this.met < 4000 && this.born >= 1e14 && b >= this.born && !(b === this.born && m.id > this.id) && h !== this.id) { this.born = b + 1; this.hi(); }
    this._who();
  }
  /* hand it on to anyone the sender cannot reach themselves */
  _pass(d, m, peer) {
    const to = [];
    for (const [p, id] of this.peers) if (p !== peer && id && id !== d.f && !m.direct.includes(id) && m.direct.length) to.push(p);
    if (to.length) try { this.act.send({ ...d, x: 1 }, { target: to }).catch(() => {}); } catch (e) { /* gone */ }
  }
  _drop(m) {
    if (!this.members.delete(m.id)) return;
    for (const [p, id] of this.peers) if (id === m.id) this.peers.set(p, "");
    this.on.leave(m, false); this._who();
  }
  /* longest here runs the show; if they go, it is the next one */
  _who() {
    let b = this.born, id = this.id;
    for (const m of this.members.values()) if (m.born < b || (m.born === b && m.id < id)) { b = m.born; id = m.id; }
    if (id !== this.hostId) { this.hostId = id; this.on.host(id === this.id); }
    this.on.change();
  }
}
