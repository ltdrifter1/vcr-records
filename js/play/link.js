/* SHRED OR DIE — what the games share: skate and surf (/skate), snow (/whiteout) and bike (/washout).
   Each page still runs on its own. This is the thread between them: H swaps tapes from
   anywhere, places in one game are doors into another, the song and the volume come with you, and
   THE TRIPLE strings two minutes each of skate, snow and bike into one score. No dependencies, safe to import in Node. */

export const GAMES = [
  { id: "skate", n: "SKATE", t: "THE STREETS", url: "/skate", leg: "/skate?trip=1" },
  { id: "surf", n: "SURF", t: "THE SEA", url: "/skate?surf=1" }, // the same page as skate, opened at the surf report
  { id: "snow", n: "SNOW", t: "WHITEOUT", url: "/whiteout", leg: "/whiteout?trip=1&mode=day" },
  { id: "bike", n: "BIKE", t: "WASHOUT", url: "/washout", leg: "/washout?trip=1&mode=day" },
];
/* the triple is the three with a two minute clock. The sea keeps its own time */
export const LEGS = GAMES.filter((g) => g.leg);
/* the same five things on the same keys, whatever is under your feet */
export const KEYS = [["A D", "STEER"], ["W", "GO"], ["S", "BRAKE"], ["SPACE", "JUMP"], ["X", "TRICK"]];
export const LEG = 120;
const NAV = { ArrowRight: "right", KeyD: "right", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowUp: "up", KeyW: "up", Enter: "ok", NumpadEnter: "ok", Space: "ok", Escape: "back", KeyH: "back" };
const SAVE = "cc.play.v1", SONG = "cc.song", TRIP = "cc.trip", HOME = "/play";
const web = typeof window !== "undefined" && typeof document !== "undefined";
export const fmt = (n) => Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const read = (s, k) => { try { return JSON.parse(window[s].getItem(k) || "null"); } catch (e) { return null; } };
const write = (s, k, v) => { try { if (v === null) window[s].removeItem(k); else window[s].setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const obj = (o) => (o && typeof o === "object" ? o : {});
const size = (o, ok = () => true) => Object.values(obj(o)).filter(ok).length;

/* what counts as surfing in skate's trick book */
export const SURFED = ["Drop In", "Late Drop", "Bottom Turn", "Top Turn", "Off the Lip", "Snap", "Cutback", "Roundhouse", "Layback 360", "Floater", "Punt", "Hand Drag", "Hang Five", "Hang Ten", "Tube Ride", "Spat Out", "All the Way In"];

/* How far along you are in each, out of their own saves. */
export function progress(get = (k) => read("localStorage", k)) {
  const s = obj(get("clubcopy-skate-v1")), w = obj(get("cc.whiteout.v1")), b = obj(get("cc.washout.v1")), c = obj(w.cain), best = (...a) => Math.max(0, ...a.map((v) => +v || 0)), medal = (l) => l && l.m > 0;
  return {
    skate: { best: best(s.pb), a: [size(s.spots), 32, "PLACES"], b: [size(s.goals), 22, "GOALS"] },
    surf: { best: best(s.surf), a: [SURFED.filter((n) => obj(s.tricks)[n]).length, SURFED.length, "TRICKS"], b: [["wv", "sa", "ht"].filter((k) => obj(s.goals)[k]).length, 3, "GOALS"] },
    snow: { best: best(w.best, obj(c.day).best, obj(c.tour).best, obj(c.abel).best), a: [size(c.lines, medal), 28, "MEDALS"], b: null },
    bike: { best: best(b.best, ...Object.values(obj(b.modes)).map((m) => obj(m).best)), a: [size(b.lines, medal), 91, "MEDALS"], b: [size(b.found), 183, "PLACES"] },
  };
}
export const saved = () => { const d = obj(read("localStorage", SAVE)); return { best: +d.best || 0, legs: Array.isArray(d.legs) ? d.legs : [], runs: +d.runs || 0, n: d.n || 0 }; };

/* ---- the triple ---- */
export function tripStart() { write("sessionStorage", TRIP, { leg: 0, s: [], at: Date.now() }); return read("sessionStorage", TRIP) ? LEGS[0].leg : null; }
/* adds a leg. Returns where that leaves you */
export function tripAdd(t, score) {
  const s = [...t.s, Math.max(0, Math.round(score))], total = s.reduce((a, b) => a + b, 0), end = s.length >= LEGS.length;
  return { leg: s.length, s, total, end, next: end ? null : LEGS[s.length] };
}

/* ---- the panel and the static, dressed the same in every game ---- */
const CSS = `@font-face{font-family:"TF Big";src:url("/fonts/Jersey10.woff2") format("woff2")}@font-face{font-family:"TF";src:url("/fonts/VT323.woff2") format("woff2")}
.tf{position:fixed;inset:0;z-index:9000;display:none;align-items:center;justify-content:center;background:rgba(12,18,20,.93);font:400 clamp(16px,2.6vh,26px)/1 "TF",monospace;color:#f0ecdf;text-align:center;letter-spacing:.06em;user-select:none;-webkit-user-select:none}
.tf.on{display:flex}.tf-in{padding:4vh 5vw;max-width:94vw}.tf h2{font:400 clamp(44px,15vh,150px)/.8 "TF Big",monospace;margin:0 0 2vh;letter-spacing:0;text-shadow:.05em .05em 0 #14181a}.tf p{margin:0 0 2vh;color:#b9cfc9}
.tf .r{display:flex;gap:1.4vh;justify-content:center;flex-wrap:wrap}.tf button{font:400 clamp(28px,8vh,80px)/.9 "TF Big",monospace;color:#f0ecdf;background:#22373c;border:0;border-radius:0;padding:1.4vh 2vh 1.1vh;min-width:24vh;cursor:pointer;box-shadow:.12em .12em 0 #0d1213}
.tf button small{display:block;font:400 clamp(14px,2.9vh,28px)/1.1 "TF",monospace;color:#9fb9b3;margin-top:.5vh}.tf button.on{background:#d8652f}.tf button.on small{color:#ffe9d6}.tf button[disabled]{opacity:.45;cursor:default}
.tf ol{list-style:none;margin:0 auto 2.4vh;padding:0;width:min(60vh,86vw)}.tf li{display:flex;justify-content:space-between;font:400 clamp(22px,4.4vh,44px)/1.05 "TF Big",monospace}.tf li.t{color:#e6c35c;border-top:2px solid #e6c35c;margin-top:.8vh;padding-top:.8vh}.tf li.x{opacity:.4}
.tf-st{position:fixed;inset:0;z-index:9001;width:100vw;height:100vh;image-rendering:pixelated;display:none}.tf-st.on{display:block}
.tf-tag{position:fixed;left:50%;bottom:2.4vh;transform:translateX(-50%);z-index:8000;font:400 clamp(16px,2.6vh,26px)/1 "TF",monospace;letter-spacing:.06em;color:#e6c35c;text-shadow:.1em .1em 0 #14181a;pointer-events:none;white-space:pre}`;
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

export class Link {
  /* h: pause() stops play, song() → {id, r, at, on}, vol() → {m, s}, typing() is somebody in a text box */
  constructor(id, h = {}) {
    this.id = id; this.h = h; this.i = GAMES.findIndex((g) => g.id === id); this.open = false; this.t = 0; this.over = false; this.trip = null; this.carry = null;
    if (!web) return;
    this.q = new URLSearchParams(location.search);
    const t = read("sessionStorage", TRIP); if (this.q.has("trip") && t && Array.isArray(t.s) && t.s.length === LEGS.findIndex((g) => g.id === id)) this.trip = t;
    this.go_ = this.q.get("go"); this.at = this.q.get("at");
    const s = read("sessionStorage", SONG); if (s && Date.now() - s.t < 90000) this.carry = s; write("sessionStorage", SONG, null);
    const st = el("style"); st.textContent = CSS; document.head.append(st);
    this.box = el("div", "tf"); this.box.setAttribute("role", "dialog"); this.in = el("div", "tf-in"); this.box.append(this.in); this.st = el("canvas", "tf-st"); this.st.width = 160; this.st.height = 90; this.tag = el("div", "tf-tag"); document.body.append(this.tag, this.box, this.st);
    document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-hop]")) this.hop(); });
    window.addEventListener("keydown", (e) => this._key(e), true);
    window.addEventListener("pageshow", (e) => { if (e.persisted) { this.st.classList.remove("on"); this.close(); this.gone = false; } });
  }
  /* straight in: through a door or on a leg, there is no title screen */
  get direct() { return !!(this.trip || this.go_); }

  _key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const f = document.activeElement; if (f && f.tagName === "INPUT" && f.type === "text") return;
    if (this.gone) { e.preventDefault(); return e.stopImmediatePropagation(); }
    if (!this.open) {
      if (e.code === "KeyH" && !e.repeat && this.i >= 0) { e.preventDefault(); e.stopImmediatePropagation(); this.hop(); }
      else if (this.trip && !this.over && e.code === "KeyR") { e.preventDefault(); e.stopImmediatePropagation(); this.say("NO DO-OVERS ON THE TRIPLE"); }
      return;
    }
    if (e.code === "Tab") return;
    e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
    const c = NAV[e.code]; if (c) this.nav(c);
  }
  /* the same panel from a pad or a phone, for games that read those themselves */
  nav(c) {
    if (!this.open || this.gone) return; const B = this.btns, d = c === "right" || c === "down" ? 1 : c === "left" || c === "up" ? -1 : 0;
    if (d) { let i = this.sel; do i = (i + d + B.length) % B.length; while (B[i].disabled); this._sel(i); }
    else if ((c === "ok" || c === "jump") && performance.now() - this.t0 > 450) B[this.sel].click();
    else if ((c === "back" || c === "pause") && this.shut) this.close();
  }
  _sel(i) { this.sel = i; this.btns.forEach((b, k) => b.classList.toggle("on", k === i)); }
  _panel(title, sub, rows, btns, shut) {
    this.in.textContent = ""; this.in.append(el("h2", "", title)); if (sub) this.in.append(el("p", "", sub));
    if (rows) { const o = el("ol"); for (const [a, b, c] of rows) { const li = el("li", c || ""); li.append(el("span", "", a), el("span", "", b)); o.append(li); } this.in.append(o); }
    const r = el("div", "r"); this.btns = btns.map(([n, s, fn, off]) => { const b = el("button", "", n); b.type = "button"; if (s) b.append(el("small", "", s)); b.disabled = !!off; b.addEventListener("click", fn); b.addEventListener("pointerenter", () => { if (!off) this._sel(this.btns.indexOf(b)); }); r.append(b); return b; }); this.in.append(r);
    this.shut = shut; this.open = true; this.t0 = performance.now(); this.box.setAttribute("aria-label", title); this.box.classList.add("on"); this._sel(Math.max(0, this.btns.findIndex((b) => !b.disabled)));
  }
  close() { this.open = false; this.box.classList.remove("on"); }

  /* H: which tape? */
  hop() {
    if (this.open || this.gone || this.over) return; if (this.h.pause) this.h.pause();
    this._panel("SWAP TAPES", this.trip ? "LEAVING ENDS THE TRIPLE" : "", null, [...GAMES.map((g, i) => [g.n, i === this.i ? "YOU ARE HERE" : g.t, () => this.to(g.url), i === this.i]), ["SHELF", "ALL FOUR", () => this.to(HOME)]], true);
  }
  say(t, s = 2.2) { this.tag.textContent = t; clearTimeout(this.tagT); this.tagT = setTimeout(() => { this.tag.textContent = ""; }, s * 1000); }

  /* off to another tape: keep the song, roll the static */
  to(url) {
    if (this.gone) return; this.gone = true; const s = this.h.song && this.h.song(), v = this.h.vol && this.h.vol(); if (s || v) write("sessionStorage", SONG, { ...s, v, t: Date.now() });
    const c = this.st.getContext("2d"), im = c.createImageData(160, 90), t0 = performance.now(); this.st.classList.add("on");
    const roll = () => { for (let i = 0; i < im.data.length; i += 4) { const y = (i / 640) | 0, n = Math.random() * 190 * (0.55 + 0.45 * Math.sin(y * 0.4 + performance.now() * 0.03)); im.data[i] = n; im.data[i + 1] = n * 1.04; im.data[i + 2] = n * 1.08; im.data[i + 3] = 255; } c.putImageData(im, 0, 0); if (performance.now() - t0 < 900) requestAnimationFrame(roll); };
    roll(); setTimeout(() => { location.href = url; }, 260);
  }

  /* the triple: call tick with every step of play. True once, when the two minutes are up */
  tick(h) { if (!this.trip || this.over) return false; this.t += h; return this.t >= LEG; }
  get left() { return Math.max(0, LEG - this.t); }
  get clock() { const s = Math.ceil(this.left); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  done(score) {
    if (!this.trip || this.over) return; this.over = true;
    const r = tripAdd(this.trip, score), rows = LEGS.map((g, i) => [g.n, i < r.leg ? fmt(r.s[i]) : "-", i < r.leg ? "" : "x"]); rows.push(["TOTAL", fmt(r.total), "t"]);
    if (!r.end) { write("sessionStorage", TRIP, { leg: r.leg, s: r.s, at: this.trip.at }); return this._panel("LEG " + r.leg + " OF 3", "TWO MINUTES UP", rows, [["NEXT: " + r.next.n, r.next.t, () => this.to(r.next.leg)], ["QUIT", "BACK TO THE SHELF", () => this.to(HOME)]], false); }
    const d = saved(), best = r.total > d.best; write("localStorage", SAVE, { best: best ? r.total : d.best, legs: best ? r.s : d.legs, runs: d.runs + 1 }); write("sessionStorage", TRIP, null);
    this._panel(fmt(r.total), best ? (d.best ? "NEW BEST TRIPLE" : "FIRST TRIPLE ON THE BOARD") : "BEST TRIPLE " + fmt(d.best), rows.slice(0, 3), [["AGAIN", "FROM THE TOP", () => { const u = tripStart(); this.to(u || HOME); }], ["SHELF", "ALL FOUR TAPES", () => this.to(HOME)]], false);
  }
}
