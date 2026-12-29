/* The soundtrack is the catalogue. Two plain <audio> elements, never routed through Web Audio (see the site README:
   iOS mutes that path on the silent switch), crossfading through a shuffle of every release in /data/catalog.json. */

const FADE = 2.4;
const HANDOFF = "vcr-player-v1"; // the site player's resume slot
/* Copies of the site on other hosts (Cloudflare previews, the old clubcopy.shop address) have no /api, so there the streams come from the real one. */
const HOST = typeof location === "undefined" ? "" : location.hostname;
export const streamBase = (host) => (/(^|\.)(clubcopy\.shop|pages\.dev)$/.test(host) ? "https://www.clubcopy.ca" : "");

export class Music {
  constructor({ volume = 0.8, last = "", onChange = () => {}, onTrack = () => {}, rnd = Math.random } = {}) {
    this.volume = volume;
    this.last = last;
    this.onChange = onChange;
    this.onTrack = onTrack;
    this.rnd = rnd;
    this.state = "loading"; // loading | idle | waiting | playing | paused | dead
    this.want = true; // the listener wants music
    this.gestured = false;
    this.catalog = null;
    this.order = [];
    this.at = -1;
    this.dead = new Set();
    this.fails = 0;
    this.peaks = {};
    this.a = this.make();
    this.b = this.make();
  }

  make() {
    const el = new Audio();
    el.preload = "auto";
    const d = { el, track: null, src: 0, gain: 0, to: 0, ok: false };
    el.addEventListener("ended", () => { if (this.a === d) this.next(false); });
    el.addEventListener("error", () => { if (d.track && el.getAttribute("src")) this.failed(d); });
    el.addEventListener("playing", () => { d.ok = true; if (this.a === d) { this.fails = 0; this.set("playing"); } });
    el.addEventListener("pause", () => { if (this.a === d && !el.ended && this.state === "playing" && !d.switching) this.set("paused"); });
    return d;
  }

  set(state) { if (state !== this.state) { this.state = state; this.onChange(state); } }

  /* rows: every playable track, flattened from the catalogue the site itself is built from. */
  load(catalog) {
    this.catalog = catalog;
    this.tracks = [];
    for (const r of catalog.releases) for (const t of r.tracks) {
      const local = typeof t.preview === "string" && /^\/?previews\//.test(t.preview) ? "/" + t.preview.replace(/^\//, "") : null;
      const urls = [];
      if (t.bandcampTrackId || t.bandcampTrack) urls.push(`${streamBase(HOST)}/api/bandcamp-stream?r=${encodeURIComponent(r.id)}&t=${encodeURIComponent(t.id)}&pipe=1`);
      if (local) urls.push(local);
      if (!urls.length) continue;
      this.tracks.push({ id: t.id, title: t.title, artist: t.artist || r.artist, release: r, n: r.tracks.indexOf(t) + 1, duration: t.duration || 0, urls, cover: "/" + String(r.coverThumb || r.cover).replace(/^\//, ""), page: r.page });
    }
    this.shuffle();
    /* Came in from another tape: same song, same place. */
    const c = this.carry, i = c ? this.order.findIndex((t) => t.id === c.id) : -1;
    if (i >= 0) { this.order.unshift(this.order.splice(i, 1)[0]); this.seek = c.at; if (!c.on) this.want = false; }
    this.set(this.tracks.length ? "idle" : "dead");
  }

  /* Fisher-Yates, then keep neighbours from different records and avoid opening on last visit's opener. */
  shuffle() {
    const o = this.tracks.filter((t) => !this.dead.has(t.id));
    for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    const prev = this.a.track;
    for (let i = 0; i < o.length; i++) {
      const p = i ? o[i - 1] : prev;
      const clash = (t) => (p && (t.release === p.release || t.artist === p.artist)) || (i === 0 && t.id === this.last);
      if (!clash(o[i])) continue;
      for (let j = i + 1; j < o.length; j++) if (!clash(o[j])) { [o[i], o[j]] = [o[j], o[i]]; break; }
    }
    this.order = o;
    this.at = -1;
  }

  peek() { if (this.at + 1 >= this.order.length) this.shuffle(); return this.order[this.at + 1] || null; }

  cue(d, track) {
    d.track = track; d.src = 0; d.ok = false; d.gain = d.to = 0;
    d.el.volume = 0;
    d.el.src = track.urls[0];
    if (this.seek) { const s = this.seek, el = d.el; this.seek = 0; el.addEventListener("loadedmetadata", () => { try { if (s < el.duration - 8) el.currentTime = s; } catch (e) { /* cannot seek: from the top */ } }, { once: true }); }
    d.el.load();
  }

  /* Start, or keep, the music going. Safe to call on every key press: it does nothing once playing. */
  start(fromGesture) {
    if (fromGesture) this.gestured = true;
    if (!this.catalog || !this.want || this.state === "playing" || this.state === "dead") return;
    if (this.state === "waiting" && !fromGesture) return;
    if (!this.a.track) {
      const t = this.peek();
      if (!t) return this.set("dead");
      this.at++;
      this.cue(this.a, t);
      this.announce(t);
    }
    this.play(this.a, true);
  }

  play(d, quick) {
    d.to = 1;
    if (quick) d.gain = Math.max(d.gain, 0.6);
    d.el.volume = d.gain * this.volume;
    const p = d.el.play();
    if (p && p.catch) p.catch((e) => {
      if (d !== this.a) return;
      if (!e || e.name !== "NotAllowedError") return;
      /* Some phones only trust the element that was playing during a tap. Give the song to that one instead. */
      const o = this.b;
      if (this.gestured && !d.moved && o.ok) {
        const t = d.track;
        d.moved = true; d.el.removeAttribute("src"); d.track = null; d.gain = d.to = 0;
        this.a = o; this.b = d; o.switching = false;
        this.cue(o, t);
        this.play(o, true);
        return;
      }
      this.set("waiting"); // autoplay policy: the first key press starts it
    });
    if (d === this.a && this.state !== "playing") this.set("waiting");
  }

  toggle() {
    if (this.state === "dead") return this.retry();
    if (this.state === "playing" || (this.state === "waiting" && this.gestured && this.want)) {
      this.want = false;
      this.a.el.pause(); this.b.el.pause();
      this.set("paused");
    } else { this.want = true; this.gestured = true; this.start(true); }
  }

  /* quick: the listener pressed skip. Otherwise the song ran out or is about to. */
  next(quick = true) {
    if (!this.catalog) return;
    if (quick) { this.want = true; this.gestured = true; }
    const t = this.peek();
    if (!t) return this.set("dead");
    this.at++;
    const old = this.a, d = this.b;
    if (d.track !== t || d.failed) this.cue(d, t);
    d.failed = false;
    this.a = d; this.b = old;
    old.to = 0; old.switching = true;
    old.fade = quick ? 0.35 : FADE;
    d.fade = quick ? 0.25 : FADE * 0.6;
    if (d.el.currentTime > 0.05) try { d.el.currentTime = 0; } catch (e) { /* not seekable yet */ }
    this.state = "waiting";
    this.play(d, quick);
    this.announce(t);
    this.onChange(this.state);
  }

  /* Next address for this track, else drop the track and move on. */
  failed(d) {
    const t = d.track;
    if (d.src + 1 < t.urls.length) {
      d.src++;
      d.el.src = t.urls[d.src];
      d.el.load();
      if (d === this.a && this.want && this.gestured) this.play(d, true);
      return;
    }
    this.dead.add(t.id);
    this.fails++;
    d.failed = true;
    if (d !== this.a) { this.order = this.order.filter((x, i) => i <= this.at || x !== t); d.track = null; return; }
    if (this.fails >= 10 || this.dead.size >= this.tracks.length) {
      d.track = null; d.el.removeAttribute("src");
      this.set("dead");
      return;
    }
    d.track = null;
    /* Streams look down: bring the tracks with a local preview to the front rather than knocking on every door. */
    if (this.fails >= 2) { const rest = this.order.splice(this.at + 1), local = (x) => x.urls.some((u) => u.startsWith("/previews/")); this.order.push(...rest.filter(local), ...rest.filter((x) => !local(x))); }
    if (this.want) { if (this.gestured) this.next(false); else { this.at++; const n = this.order[this.at]; if (n) { this.cue(d, n); this.announce(n); this.play(d, true); } } }
  }

  retry() {
    this.dead.clear(); this.fails = 0; this.want = true; this.gestured = true;
    this.a.track = this.b.track = null;
    if (!this.catalog || !this.tracks.length) return;
    this.shuffle();
    this.state = "idle";
    this.start(true);
  }

  announce(t) {
    this.last = t.id;
    this.onTrack(t);
    this.loadPeaks(t);
    if (typeof navigator !== "undefined" && "mediaSession" in navigator && typeof MediaMetadata !== "undefined") {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.release.title, artwork: [{ src: t.cover, sizes: "480x480", type: "image/webp" }] });
        navigator.mediaSession.setActionHandler("play", () => { if (this.state !== "playing") this.toggle(); });
        navigator.mediaSession.setActionHandler("pause", () => { if (this.state === "playing") this.toggle(); });
        navigator.mediaSession.setActionHandler("nexttrack", () => this.next(true));
      } catch (e) { /* older browser */ }
    }
  }

  loadPeaks(t) {
    if (this.peaks[t.id] !== undefined) return;
    this.peaks[t.id] = null;
    fetch(`/data/peaks/${encodeURIComponent(t.id)}.json`).then((r) => (r.ok ? r.json() : null)).then((j) => { this.peaks[t.id] = (j && j.peaks) || null; }).catch(() => {});
  }

  get track() { return this.a.track; }

  update(dt) {
    for (const d of [this.a, this.b]) {
      if (d.gain !== d.to) {
        const s = dt / (d.fade || 0.5);
        d.gain = d.gain < d.to ? Math.min(d.to, d.gain + s) : Math.max(d.to, d.gain - s);
        d.el.volume = Math.max(0, Math.min(1, d.gain * this.volume));
        if (d.gain === 0 && d.to === 0) { d.el.pause(); d.switching = false; }
      }
    }
    const el = this.a.el;
    if (this.state !== "playing" || !isFinite(el.duration)) return;
    const left = el.duration - el.currentTime;
    if (left < 25 && el.duration > 30) {
      const t = this.peek();
      if (t && this.b.track !== t && this.b.gain === 0) this.cue(this.b, t);
    }
    if (left < FADE && el.duration > 12) this.next(false);
  }

  setVolume(v) { this.volume = v; for (const d of [this.a, this.b]) d.el.volume = Math.max(0, Math.min(1, d.gain * v)); }

  /* 0..1 loudness for the speaker stacks: the site's own waveform data at the playhead, with a pulse on top. */
  level(time) {
    const { el, track } = this.a;
    if (this.state !== "playing" || !track) return 0;
    const pk = this.peaks[track.id];
    const len = isFinite(el.duration) && el.duration > 0 ? el.duration : track.duration || 200;
    const t = el.currentTime;
    const base = pk && pk.length ? pk[Math.min(pk.length - 1, Math.floor((t / Math.max(len, 1)) * pk.length))] : 0.6;
    return Math.min(1, base * (0.55 + 0.45 * Math.abs(Math.sin(t * 6.9)) + 0.15 * Math.sin(time * 31)));
  }

  /* What is on, for whichever tape plays next. */
  song() { const { el, track: t } = this.a; return t ? { id: t.id, at: el.currentTime || 0, on: this.state === "playing" } : null; }

  /* Leaving for the shop: hand the song to the site's own player so it carries on there. */
  handoff(store) {
    const { el, track: t } = this.a;
    if (!t || this.state !== "playing") return;
    const r = t.release;
    try {
      store.setItem(HANDOFF, JSON.stringify({ v: 2, releaseId: r.id, trackId: t.id, time: el.currentTime || 0, intent: true, kind: "release", title: t.title, artist: t.artist, releaseTitle: r.title, cover: r.coverThumb || r.cover, catalogue: r.catalogue || "", genre: r.genre || "", trackNum: t.n, tracksCount: r.tracks.length, durationSec: t.duration || 0, permalink: "", page: r.page, year: r.year || "" }));
    } catch (e) { /* no storage: the shop just starts quiet */ }
  }
}
