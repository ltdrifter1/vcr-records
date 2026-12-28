/* WHITEOUT — interface controller and saved scores. */

const KEY = "cc.whiteout.v1";
const $ = (id) => document.getElementById(id);
export const fmt = (n) => Math.round(n).toLocaleString("en-US");
const ampm = (m) => { const h = Math.floor(m / 60); return ((h + 11) % 12) + 1 + ":" + String(Math.floor(m % 60)).padStart(2, "0") + (h < 12 ? " AM" : " PM"); };
const MODE_TXT = {
  day: ["STORM DAY. 2 T-BARS, 21 RUNS", [["A D", "STEER"], ["SPACE", "JUMP"], ["Z", "GRAB"], ["X", "SPIN"], ["W", "PUSH"], ["E", "T-BAR"]]],
  tour: ["DUCK THE ROPE. SKIN HOME", [["B", "BEACON"], ["S", "DUCK"], ["T", "SPLIT"], ["W", "SKIN"], ["A D", "STEER"], ["SPACE", "JUMP"]]],
  endless: ["NO BOTTOM. OUTRUN THE SLIDE", [["A D", "STEER"], ["SPACE", "JUMP"], ["Z", "GRAB"], ["X", "SPIN"], ["SHIFT", "TUCK"], ["R", "RESTART"]]],
};
const clock = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");

export class Store {
  constructor() {
    this.data = { best: 0, bestCombo: 0, bestDist: 0, runs: 0, top: [], music: 6, sfx: 7 };
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (raw && typeof raw === "object") Object.assign(this.data, raw);
    } catch (e) {}
    if (!Array.isArray(this.data.top)) this.data.top = [];
    if (!this.data.cain || typeof this.data.cain !== "object") this.data.cain = {};
  }
  /* Endless keeps its original record; the Mount Cain modes each have their own. */
  of(mode) {
    if (!mode || mode === "endless") return this.data;
    const c = this.data.cain;
    if (!c[mode] || !Array.isArray(c[mode].top)) c[mode] = { best: 0, bestCombo: 0, bestDist: 0, runs: 0, top: [] };
    return c[mode];
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {}
  }
  /* Record a finished run. Returns { isBest, rank }. */
  record(r) {
    const d = this.of(r.mode);
    const isBest = r.score > d.best;
    if (isBest) d.best = r.score;
    d.bestCombo = Math.max(d.bestCombo, r.combo);
    d.bestDist = Math.max(d.bestDist, r.dist);
    d.runs += 1;
    const row = { s: r.score, c: r.combo, d: Math.round(r.dist), at: Date.now() };
    d.top.push(row);
    d.top.sort((a, b) => b.s - a.s);
    d.top = d.top.slice(0, 5);
    this.save();
    return { isBest, rank: d.top.indexOf(row) };
  }
}

export class UI {
  constructor(store) {
    this.store = store;
    this.root = $("ui");
    this.el = {};
    for (const id of ["hScore", "hCombo", "hMult", "hComboBar", "hDist", "hTime", "hSpeed", "hSpeedBar", "hSlide", "hGap", "hGapN", "hZone", "hPot", "hPops", "hToasts", "hWarn",
      "tBest", "modes", "modeTxt", "keysT", "btnMenu", "btnQuit", "hBeacon", "hGoal", "hArrow", "hGoalT", "hHint", "hStep", "hStride", "hTick", "hGlide", "hMap", "stats", "oHead", "oScore", "oBest", "oTable", "over", "deck", "dkTitle", "dkArtist", "dkPlay", "dkSkip", "dkMusic", "dkSfx",
      "btnRetry", "btnResume", "flash", "osdMode", "osdDate", "brandLogo", "nogl"]) this.el[id] = $(id);
    this.last = {};
    this.screenName = "boot";
    const now = new Date();
    const mon = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][now.getMonth()];
    this.el.osdDate.textContent = mon + ". " + String(now.getDate()).padStart(2, " ") + " 1998";
    this._brand();
    this.el.dkMusic.value = store.data.music;
    this.el.dkSfx.value = store.data.sfx;
  }
  /* The label mark, redrawn small so it sits on the same pixel grid. */
  _brand() {
    const cv = this.el.brandLogo, cx = cv.getContext("2d");
    const img = new Image();
    img.onload = () => {
      cx.imageSmoothingEnabled = true;
      cx.clearRect(0, 0, cv.width, cv.height);
      cx.drawImage(img, 0, 0, cv.width, cv.height);
      const d = cx.getImageData(0, 0, cv.width, cv.height);
      for (let i = 0; i < d.data.length; i += 4) {
        const a = d.data[i + 3] > 96 ? 255 : 0; // hard edge, paper white
        d.data[i] = 238; d.data[i + 1] = 240; d.data[i + 2] = 232; d.data[i + 3] = a;
      }
      cx.putImageData(d, 0, 0);
    };
    img.src = "/club-copy-nav-ink.webp";
  }
  setPx(px) { document.body.style.setProperty("--u", px + "px"); }
  screen(name) {
    this.screenName = name;
    this.root.dataset.screen = name;
    this.el.osdMode.textContent = name === "over" ? "STOP" : "PLAY";
    this.el.osdMode.parentNode.dataset.m = name === "over" ? "stop" : "play";
    if (name === "title") this.el.tBest.textContent = fmt(this.store.of(this.picked).best);
    if (name !== "hud") this.el.deck.classList.remove("tick");
  }
  noGL() { this.root.dataset.screen = "nogl"; this.el.nogl.hidden = false; }

  _txt(id, v) {
    if (this.last[id] !== v) { this.last[id] = v; this.el[id].textContent = v; }
  }
  hud(h) {
    this._txt("hScore", fmt(h.score));
    this._txt("hDist", fmt(h.dist) + " M");
    this._txt("hTime", clock(h.time));
    this._txt("hSpeed", String(Math.round(h.kmh)));
    this.el.hSpeedBar.style.width = Math.round(Math.min(1, h.speedFrac) * 100) + "%";
    this.el.hSpeedBar.parentNode.parentNode.classList.toggle("max", h.speedFrac > 0.96);
    const on = h.chain > 0;
    this.el.hCombo.classList.toggle("on", on);
    this.el.hCombo.classList.toggle("hot", h.chain >= 6);
    if (on) {
      this._txt("hMult", "x" + (h.chain + 1));
      this.el.hComboBar.style.width = Math.round(h.comboT * 100) + "%";
    }
    this.el.hGap.style.width = Math.round(Math.max(0, Math.min(1, h.gap / 200)) * 100) + "%";
    this._txt("hGapN", Math.max(0, Math.round(h.gap)) + " M");
    this.el.hSlide.classList.toggle("near", h.gap < 60);
    this.el.hWarn.classList.toggle("on", h.gap < 45);
  }
  pot(text, pts) {
    const key = text + "|" + pts;
    if (this.last.pot === key) return;
    this.last.pot = key;
    this.el.hPot.classList.toggle("long", text.length > 30);
    this.el.hPot.innerHTML = text ? text + (pts ? "<b>" + fmt(pts) + "</b>" : "") : "";
  }
  pop(title, points, note, kind) {
    const box = this.el.hPops;
    while (box.children.length > 1) box.firstChild.remove();
    for (const c of box.children) c.style.opacity = "0.25";
    const d = document.createElement("div");
    d.className = "pop " + (kind || "") + (title.length > 30 ? " longer" : title.length > 20 ? " long" : "");
    d.innerHTML = '<span class="t"></span>' + (points ? '<span class="p"></span>' : "") + (note ? '<span class="q"></span>' : "");
    d.children[0].textContent = title;
    if (points) d.children[1].textContent = points;
    if (note) d.lastChild.textContent = note;
    d.addEventListener("animationend", () => d.remove());
    box.appendChild(d);
  }
  toast(text, pts) {
    const box = this.el.hToasts;
    while (box.children.length > 4) box.firstChild.remove();
    const d = document.createElement("div");
    d.className = "toast";
    d.textContent = text + " ";
    if (pts) { const b = document.createElement("b"); b.textContent = pts; d.appendChild(b); }
    d.addEventListener("animationend", () => d.remove());
    box.appendChild(d);
  }
  pick(m) {
    this.picked = m;
    for (const b of this.el.modes.children) b.classList.toggle("sel", b.dataset.mode === m);
    this.el.modeTxt.textContent = MODE_TXT[m][0];
    this.el.keysT.innerHTML = MODE_TXT[m][1].map(([k, t]) => "<li>" + k.split(" ").map((q) => "<kbd>" + q + "</kbd>").join("") + t + "</li>").join("");
    this.el.tBest.textContent = fmt(this.store.of(m).best);
  }
  mode(m) { this.root.dataset.mode = m; this.last = { track: this.last.track }; }
  wait(on, msg) { this.el.modeTxt.textContent = on ? "LOADING THE MOUNTAIN" : msg || MODE_TXT[this.picked][0]; }
  ff(on) { this.root.classList.toggle("ff", on); }
  /* Mount Cain display. */
  cain(h) {
    const e = this.el, day = h.mode === "day";
    this._txt("hScore", fmt(h.score));
    this._txt("hDist", day ? ampm(h.clock) : clock(h.time));
    this._txt("hTime", day ? h.runs + "/21 RUNS" : fmt(h.vert) + " M VERT");
    this._txt("hSpeed", String(Math.round(h.kmh)));
    e.hSpeedBar.style.width = Math.round(Math.min(1, Math.max(0, h.speedFrac)) * 100) + "%";
    e.hSpeed.parentNode.classList.toggle("max", h.speedFrac > 0.96);
    const on = h.chain > 0;
    e.hCombo.classList.toggle("on", on); e.hCombo.classList.toggle("hot", h.chain >= 6);
    if (on) { this._txt("hMult", "x" + (h.chain + 1)); e.hComboBar.style.width = Math.round(h.comboT * 100) + "%"; }
    if (h.beacon !== null) { this._txt("hBeacon", h.beacon ? "BEACON SEND" : "BEACON OFF"); e.hBeacon.classList.toggle("on", h.beacon); }
    e.hGoal.classList.toggle("on", !!h.goal && !h.step);
    if (h.goal) { this._txt("hGoalT", h.goal.t + " " + fmt(Math.round(h.goal.m / 10) * 10) + " M"); e.hArrow.style.transform = "rotate(" + Math.round((h.goal.a * 57.3) / 15) * 15 + "deg)"; }
    this._txt("hHint", h.hint);
    e.hStep.classList.toggle("on", !!h.step);
    if (h.step) { const k = h.step.i + h.step.k; if (this.last.step !== k) { this.last.step = k; e.hStep.innerHTML = "<kbd>" + h.step.k + "</kbd><span>" + h.step.n + "</span><i>" + (h.step.i + 1) + "/" + h.step.of + "</i>"; } }
    e.hStride.classList.toggle("on", h.stride >= 0);
    if (h.stride >= 0) { e.hTick.style.left = Math.round(h.stride * 100) + "%"; e.hGlide.style.width = Math.round(h.glide * 100) + "%"; }
    e.hWarn.classList.toggle("on", h.slab >= 0);
  }
  /* A pocket trail map, drawn from the same survey as the ground. */
  map(x, d, th, W, out, tour) {
    const cv = this.el.hMap, cx = cv.getContext("2d"), K = 0.05, H = cv.height;
    const X = (q) => Math.round((q - 380) * K) + 0.5, Y = (q) => Math.round(H - (q - 200) * K) + 0.5;
    if (!this._base) {
      const b = (this._base = document.createElement("canvas")); b.width = cv.width; b.height = H;
      const c = b.getContext("2d");
      const line = (P, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); P.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1])))); c.stroke(); };
      c.fillStyle = "rgba(15,24,26,0.62)"; c.fillRect(0, 0, cv.width, H);
      for (const r of W.m.runs) line(r.p, ["#7fc08f", "#86b7d8", "#eef0e8"][r.d], 1);
      for (const l of W.lifts) if (!l.tow) line([[l.x0, l.d0], [l.x1, l.d1]], "#d9683a", 1);
      c.setLineDash([2, 2]); line(W.poly.concat([W.poly[0]]), "#dcc57c", 1); c.setLineDash([]);
      this._skin = () => { const g = cx; g.strokeStyle = "#a9cbd6"; g.setLineDash([1, 1]); g.beginPath(); W.m.skin.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke(); g.setLineDash([]); };
    }
    cx.clearRect(0, 0, cv.width, H); cx.drawImage(this._base, 0, 0);
    if (tour) this._skin();
    const px = Math.floor(X(x)), py = Math.floor(Y(d));
    cx.fillStyle = "#0f181a"; cx.fillRect(px - 2, py - 2, 5, 5);
    cx.fillStyle = "#dcc57c"; cx.fillRect(px - 1, py - 1, 3, 3);
    cx.fillRect(px + Math.round(Math.sin(th) * 3), py - Math.round(Math.cos(th) * 3), 1, 1);
  }
  zone(name, d) {
    const z = this.el.hZone;
    z.textContent = name;
    z.dataset.d = d === undefined ? -1 : d;
    z.classList.remove("on");
    void z.offsetWidth;
    z.classList.add("on");
  }
  clearHud() {
    this.el.hPops.textContent = ""; this.el.hToasts.textContent = ""; this.el.hPot.textContent = ""; this.last.pot = "";
    this.root.classList.remove("ff"); this.el.hStep.classList.remove("on"); this.el.hStride.classList.remove("on"); this.el.hGoal.classList.remove("on"); this.el.hHint.textContent = ""; this.last.hHint = "";
    this.el.hZone.classList.remove("on"); this.el.hWarn.classList.remove("on");
  }
  flash(a, ms) {
    const f = this.el.flash;
    f.style.transition = "none";
    f.style.opacity = a;
    void f.offsetWidth;
    f.style.transition = "opacity " + ms + "ms steps(8)";
    f.style.opacity = 0;
  }
  over(r, rec) {
    const e = this.el;
    e.oHead.textContent = r.head || "BURIED AT " + fmt(r.dist) + " M \u00b7 " + clock(r.time);
    e.over.classList.toggle("is-good", !!r.good);
    const own = this.store.of(r.mode);
    e.over.classList.toggle("is-best", rec.isBest);
    e.oBest.textContent = fmt(own.best);
    const rows = r.stats || [["BIGGEST COMBO", fmt(r.combo)], ["DISTANCE", fmt(r.dist) + " M"], ["BEST TRICK", r.trick ? r.trick.name + "  " + fmt(r.trick.pts) : "-"]];
    e.stats.textContent = "";
    for (const [k, v] of rows) { const q = document.createElement("div"), a = document.createElement("dt"), b = document.createElement("dd"); a.textContent = k; b.textContent = v; q.append(a, b); e.stats.appendChild(q); }
    e.oTable.textContent = "";
    own.top.forEach((row, i) => {
      const li = document.createElement("li");
      li.textContent = i + 1 + ". " + fmt(row.s);
      if (i === rec.rank) li.className = "now";
      e.oTable.appendChild(li);
    });
    // count the score up, arcade style
    const t0 = performance.now(), total = r.score;
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / 900);
      e.oScore.textContent = fmt(total * (1 - Math.pow(1 - k, 3)));
      if (k < 1 && this.screenName === "over") requestAnimationFrame(tick);
      else e.oScore.textContent = fmt(total);
    };
    this.screen("over");
    requestAnimationFrame(tick);
  }

  /* soundtrack panel */
  music(m) {
    const e = this.el, t = m.cur;
    e.deck.dataset.status = m.status;
    e.dkPlay.textContent = m.status === "playing" || m.status === "loading" ? "PAUSE" : "PLAY";
    let title, artist;
    if (m.status === "offline") { title = "SOUNDTRACK OFFLINE"; artist = "PLAY TO TRY AGAIN"; }
    else if (m.status === "blocked") { title = "PRESS PLAY FOR SOUND"; artist = "\u00a0"; }
    else if (t && m.want) { title = t.title.toUpperCase(); artist = t.artist.toUpperCase(); }
    else { title = "PRESS ANY KEY"; artist = "FOR SOUND"; }
    const key = title + "|" + artist;
    if (this.last.track !== key) {
      const changed = this.last.track !== undefined && t && m.want;
      this.last.track = key;
      const span = e.dkTitle.firstElementChild;
      span.textContent = title;
      e.dkArtist.textContent = artist;
      e.dkTitle.classList.remove("scroll");
      requestAnimationFrame(() => {
        const over = span.offsetWidth - e.dkTitle.parentNode.clientWidth;
        if (over > 4) {
          e.dkTitle.style.setProperty("--shift", -over + "px");
          e.dkTitle.style.setProperty("--dur", Math.max(4, over / 30) + "s");
          e.dkTitle.classList.add("scroll");
        }
      });
      if (changed && this.screenName === "hud") this.ticker();
    }
  }
  ticker() {
    const d = this.el.deck;
    d.classList.remove("tick");
    void d.offsetWidth;
    d.classList.add("tick");
  }
}
