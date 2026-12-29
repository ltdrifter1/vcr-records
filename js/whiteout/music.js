/* WHITEOUT — the soundtrack. A shuffled deck built at runtime from the Club
   Copy catalogue (data/catalog.json), streamed the way the site player
   streams it: /api/bandcamp-stream first, the release's preview file as a
   fallback. Nothing here is hard-coded; a track that will not load is
   skipped, and if nothing loads the player says so.

   The stream endpoint only exists on the Vercel deployment (www.clubcopy.ca).
   clubcopy.shop serves the same pages without it, so on any other host the
   deck falls back to that endpoint on the home origin. */

const HOME = "https://www.clubcopy.ca";

const GENRE_WEIGHT = { "drum & bass": 6, jungle: 6, "uk garage": 2.2, downtempo: 1.6, house: 1.2, jazz: 1 };

function weightOf(release, track) {
  const g = String(release.genre || "").toLowerCase();
  let w = GENRE_WEIGHT[g] || 1;
  if (/jungle|d ?n ?b|drum/i.test(track.title + " " + release.title)) w = Math.max(w, 6);
  return w;
}

export class Music {
  constructor() {
    this.audio = null;
    this.tracks = [];
    this.deck = [];
    this.cur = null;
    this.status = "idle"; // idle | loading | playing | paused | blocked | offline
    this.vol = 0.6;
    this.want = false; // the listener asked for music
    this.fails = 0;
    this.noApi = false;
    this.listeners = [];
    this.ready = this._load();
  }
  on(fn) { this.listeners.push(fn); }
  _emit() { for (const fn of this.listeners) fn(this); }
  _set(status) { this.status = status; this._emit(); }

  async _load() {
    try {
      const res = await fetch("/data/catalog.json", { cache: "no-cache" });
      if (!res.ok) throw new Error("catalog " + res.status);
      const cat = await res.json();
      const host = location.hostname;
      const local = host === "localhost" || host === "127.0.0.1";
      const away = !local && location.origin !== HOME;
      const out = [];
      for (const r of cat.releases || []) {
        for (const t of r.tracks || []) {
          const file = t.preview ? (t.preview.charAt(0) === "/" ? t.preview : "/" + t.preview) : "";
          const streams = !!(t.bandcampTrackId || t.soundcloud || r.bandcampUrl || r.bandcamp);
          if (!streams && !file) continue;
          const api = "/api/bandcamp-stream?r=" + encodeURIComponent(r.id) + "&t=" + encodeURIComponent(t.id);
          const srcs = [];
          if (local && file) srcs.push(file);
          if (streams) {
            srcs.push(api + "&pipe=1", api + "&pipe=1&retry=1", api);
            if (away) srcs.push(HOME + api + "&pipe=1", HOME + api);
          }
          if (file && !srcs.includes(file)) srcs.push(file);
          out.push({
            id: t.id, title: t.title, artist: r.artist, release: r.title, genre: r.genre || "",
            cover: r.coverThumb ? "/" + String(r.coverThumb).replace(/^\//, "") : "", page: r.page || "",
            srcs, file, w: weightOf(r, t),
          });
        }
      }
      // Without the site's API (a plain static server) only the preview files can play.
      const withFile = out.filter((t) => t.file);
      this.tracks = local && withFile.length ? withFile : out;
      if (!this.tracks.length) throw new Error("no playable tracks");
      this._shuffle();
      const c = this.carry, i = c ? this.deck.findIndex((t) => t.id === c.id) : -1; // came in from another tape: same song, same place
      if (i >= 0) { this.deck.unshift(this.deck.splice(i, 1)[0]); this.want = true; this.fails = 0; this._next(c.at, !c.on); }
      else if (this.want) this._next();
      else this._emit();
    } catch (e) {
      this.error = String((e && e.message) || e);
      this._set("offline");
    }
  }
  /* Weighted shuffle: every track plays once per pass, jungle and D&B surface first. */
  _shuffle() {
    const last = this.cur;
    const deck = this.tracks
      .map((t) => ({ t, k: Math.pow(Math.random(), 1 / t.w) }))
      .sort((a, b) => b.k - a.k)
      .map((x) => x.t);
    if (deck.length > 1 && deck[0] === last) deck.push(deck.shift());
    this.deck = deck;
  }
  _ensureAudio() {
    if (this.audio) return;
    const a = (this.audio = new Audio());
    a.preload = "auto";
    a.volume = this.vol;
    try { a.referrerPolicy = "no-referrer"; } catch (e) {}
    a.addEventListener("ended", () => this._next());
    a.addEventListener("error", () => this._fail());
    a.addEventListener("loadedmetadata", () => { try { if (this.seek && this.seek < a.duration - 8) a.currentTime = this.seek; } catch (e) {} });
    a.addEventListener("playing", () => {
      if (this.cur && this.srcIdx > 0 && String(this.cur.srcs[this.srcIdx]).indexOf(HOME) === 0) this.noApi = true;
      this.fails = 0; this.seek = 0; clearTimeout(this._stall); this._set("playing"); });
    a.addEventListener("pause", () => { if (!a.ended && this.status === "playing") this._set("paused"); });
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.setActionHandler("play", () => this.toggle(true));
        navigator.mediaSession.setActionHandler("pause", () => this.toggle(false));
        navigator.mediaSession.setActionHandler("nexttrack", () => this.skip());
      } catch (e) {}
    }
  }
  _next(at = 0, held = false) {
    this.seek = at; this.held = held;
    if (!this.tracks.length) return;
    if (!this.deck.length) this._shuffle();
    this.cur = this.deck.shift();
    this.srcIdx = 0;
    this._play();
  }
  _play() {
    this._ensureAudio();
    const t = this.cur, a = this.audio;
    if (this.noApi) while (this.srcIdx < t.srcs.length - 1 && t.srcs[this.srcIdx].indexOf("/api/") === 0) this.srcIdx++;
    this._set("loading");
    a.src = t.srcs[this.srcIdx];
    clearTimeout(this._stall);
    if (this.held) { this.held = false; return this._set("paused"); } // it was paused over there: it stays paused
    this._stall = setTimeout(() => { if (this.status === "loading") this._fail(); }, 20000);
    const p = a.play();
    if (p && p.catch) {
      p.catch((err) => {
        if (err && err.name === "NotAllowedError") { clearTimeout(this._stall); this._set("blocked"); }
        // AbortError: superseded by a newer load; other failures arrive as "error" events
      });
    }
    if ("mediaSession" in navigator && window.MediaMetadata) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: t.title, artist: t.artist, album: t.release,
          artwork: t.cover ? [{ src: t.cover, sizes: "480x480", type: "image/webp" }] : [],
        });
      } catch (e) {}
    }
  }
  _fail() {
    clearTimeout(this._stall);
    const t = this.cur;
    if (!t) return;
    if (++this.srcIdx < t.srcs.length) return this._play();
    // this track is not reachable right now: move on, but give up if nothing is
    if (++this.fails >= Math.min(6, this.tracks.length)) {
      this.want = false;
      this.error = "No Club Copy stream answered.";
      return this._set("offline");
    }
    this._next();
  }

  /* Call from a user gesture. Starts the deck once; later calls do nothing. */
  start() {
    if (this.want) { if (this.status === "blocked") this._play(); return; }
    this.want = true;
    this.fails = 0;
    if (this.tracks.length) this._next();
  }
  toggle(force) {
    if (!this.want || this.status === "offline") { this.want = false; this.status = "idle"; return this.start(); }
    const a = this.audio;
    if (!a) return;
    const play = force === undefined ? a.paused : force;
    if (play) { const p = a.play(); if (p && p.catch) p.catch(() => {}); if (this.status === "paused") this._set("loading"); }
    else { a.pause(); this._set("paused"); }
  }
  /* what is on, for whoever plays next */
  song() { return this.cur && this.audio ? { id: this.cur.id, at: this.audio.currentTime || 0, on: !this.audio.paused } : null; }
  skip() {
    if (!this.tracks.length) return;
    this.want = true;
    this.fails = 0;
    this._next();
  }
  setVolume(v) {
    this.vol = v;
    if (this.audio) this.audio.volume = v;
  }
}
