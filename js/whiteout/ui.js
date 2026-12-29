/* WHITEOUT — interface controller and saved scores. */
import { medalAt, MEDALS } from "./lines.js";

const KEY = "cc.whiteout.v1";
const $ = (id) => document.getElementById(id);
export const fmt = (n) => Math.round(n).toLocaleString("en-US");
const ampm = (m) => { const h = Math.floor(m / 60); return ((h + 11) % 12) + 1 + ":" + String(Math.floor(m % 60)).padStart(2, "0") + (h < 12 ? " AM" : " PM"); };
const MODE_TXT = {
  day: ["STORM DAY. 2 T-BARS, 21 RUNS", [["A D", "STEER"], ["SPACE", "JUMP"], ["Z", "GRAB"], ["X", "SPIN"], ["C", "FLIP"], ["W", "FASTER"], ["S", "SLOWER"], ["E", "T-BAR"], ["L", "LINE BOOK"]]],
  tour: ["SPLITBOARD. DEATH CHUTE, 3 O'CLOCK", [["B", "BEACON"], ["S", "DUCK"], ["T", "SPLIT"], ["A D", "STEER, SKIN"], ["SPACE", "JUMP"], ["L", "LINE BOOK"]]],
  abel: ["SPLITBOARD. DREAM CHUTE, HEAVEN, HELL", [["B", "BEACON"], ["S", "DUCK"], ["T", "SPLIT"], ["A D", "STEER, SKIN"], ["SPACE", "JUMP"], ["L", "LINE BOOK"]]],
  endless: ["NO BOTTOM. OUTRUN THE SLIDE", [["A D", "STEER"], ["SPACE", "JUMP"], ["Z", "GRAB"], ["X", "SPIN"], ["C", "FLIP"], ["R", "RESTART"], ["W", "FASTER"], ["S", "SLOWER"]]],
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
  /* Every named line on the hill keeps its best and its medal. */
  line(n) {
    const c = this.data.cain;
    if (!c.lines || typeof c.lines !== "object") c.lines = {};
    const l = c.lines[n];
    return l && l.b >= 0 ? l : { b: 0, m: 0 };
  }
  lineDone(n, pts, m) {
    const was = this.line(n), best = pts > was.b;
    this.data.cain.lines[n] = { b: Math.max(pts, was.b), m: Math.max(m, was.m) };
    this.save();
    return { best };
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
      "tBest", "btnCrew", "hCrew", "hTags", "modes", "modeTxt", "keysT", "btnMenu", "btnQuit", "hBeacon", "hGoal", "hArrow", "hGoalT", "hHint", "hStep", "hStride", "hTick", "hGlide", "hMap", "hAtt", "hAttN", "hAttP", "hAttBar", "hAttT", "hCard", "hDare", "hHeat", "hHeatBar", "hBuff", "oNext", "hBubs", "hGame", "hGameT", "bkList", "bkSum", "stats", "oHead", "oScore", "oBest", "oTable", "over", "deck", "dkTitle", "dkArtist", "dkPlay", "dkSkip", "dkMusic", "dkSfx",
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
  setPx(px) { document.body.style.setProperty("--u", Math.min(px, innerWidth / 412) + "px"); } // squarer windows: shrink before the menus clip
  screen(name) {
    this.screenName = name;
    this.root.dataset.screen = name;
    this.el.osdMode.textContent = name === "over" ? "STOP" : "PLAY";
    this.el.osdMode.parentNode.dataset.m = name === "over" ? "stop" : "play";
    if (name === "title") this.el.tBest.textContent = fmt(this.store.of(this.picked).best);
    if (name !== "hud") this.el.deck.classList.remove("tick");
  }
  /* The line book: what you have ridden, and what is still up there. */
  book(on) {
    if (!on) { this.screen(this.behind || "title"); this.behind = null; return; }
    this.behind = this.screenName;
    const e = this.el, W = this.W;
    e.bkList.textContent = "";
    if (!W || !W.ready) { e.bkSum.textContent = "LOADING THE MOUNTAIN"; return this.screen("book"); }
    let sum = 0, tot = 0;
    const seen = {}, put = (t, c, v, m) => { const li = document.createElement("li"), a = document.createElement("span"), b = document.createElement("b"); li.className = c; if (m !== undefined) li.dataset.m = m; a.textContent = t; b.textContent = v; li.append(a, b); e.bkList.appendChild(li); };
    const row = (r) => {
      if (seen[r.n] || r.n === "Cat Track") return;
      seen[r.n] = 1; tot += 3;
      const l = this.store.line(r.n); sum += l.m;
      put(r.n.toUpperCase(), "", l.b ? fmt(l.b) : fmt(medalAt(Math.round(W.medLen[r.n]))[0]), l.b ? l.m : -1);
    };
    put("IN BOUNDS", "hd", ""); W.inRuns.forEach(row);
    put("WEST BOWL", "hd", ""); W.m.lines.filter((l) => l.z === "west").forEach(row);
    put("ABEL", "hd", ""); W.m.lines.filter((l) => l.z === "abel").forEach(row);
    const nest = this.store.data.cain.nest; put("SECRETS", "hd", ""); put(nest ? "THE NEST" : "? ? ?", "", nest ? "FOUND" : "ASK AT THE BAR", nest ? 3 : -1);
    e.bkSum.textContent = "MEDALS " + sum + " OF " + tot;
    this.screen("book");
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
  /* Good news waits its turn instead of landing on top of the trick that earned it. */
  popNext(...a) {
    const now = performance.now(), at = (this.popAt = Math.max(now, (this.popAt || 0) + 900));
    if (at <= now) return this.pop(...a);
    const id = setTimeout(() => { this.waits = this.waits.filter((q) => q !== id); this.pop(...a); this.popAt = at; }, at - now);
    (this.waits = this.waits || []).push(id);
  }
  pop(title, points, note, kind) {
    this.popAt = Math.max(this.popAt || 0, performance.now());
    const box = this.el.hPops;
    box.textContent = "";
    const d = document.createElement("div");
    d.className = "pop " + (kind || "") + (title.length > 30 ? " longer" : title.length > 20 ? " long" : "");
    d.innerHTML = '<span class="t"></span>' + (points ? '<span class="p"></span>' : "") + (note ? '<span class="q"></span>' : "");
    d.children[0].textContent = title;
    if (points) d.children[1].textContent = points;
    if (note) d.lastChild.textContent = note;
    d.addEventListener("animationend", () => d.remove());
    box.appendChild(d);
  }
  /* What that run was worth. */
  card(name, pts, m, best, note) {
    const c = this.el.hCard;
    c.innerHTML = "<span></span><b></b><i></i><u></u>";
    c.children[0].textContent = name; c.children[1].textContent = fmt(pts); c.children[2].textContent = m ? MEDALS[m] : "NO MEDAL"; c.children[3].textContent = (best ? "NEW BEST.  " : "") + note;
    c.dataset.m = m;
    c.classList.remove("on"); void c.offsetWidth; c.classList.add("on");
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
  /* What somebody just dared you to do. */
  dare(d, n) {
    const e = this.el.hDare;
    e.classList.toggle("on", !!d);
    if (!d) return;
    e.innerHTML = "<span></span><b></b><i></i>";
    e.children[0].textContent = d.from + " SAYS" + (n ? "  X" + (n + 1) : ""); e.children[1].textContent = d.t; e.children[2].textContent = d.how + "   +" + fmt(d.pts);
  }
  heat(k, hot) {
    const w = Math.round(k * 50) * 2;
    if (this.last.heat === w + (hot ? "h" : "")) return;
    this.last.heat = w + (hot ? "h" : "");
    this.el.hHeat.classList.toggle("on", k > 0.02); this.el.hHeat.classList.toggle("hot", !!hot);
    this.el.hHeatBar.style.width = w + "%";
  }
  buff(t) { this._txt("hBuff", t); }
  bubbles(list) {
    const e = this.el.hBubs;
    while (e.children.length > list.length) e.lastChild.remove();
    while (e.children.length < list.length) e.appendChild(document.createElement("div"));
    list.forEach(([t, x, y], i) => { const c = e.children[i]; if (c.textContent !== t) c.textContent = t; c.style.left = x.toFixed(1) + "%"; c.style.top = y.toFixed(1) + "%"; });
  }
  /* names over heads: [name, what they said or did, x%, y%, colour] */
  tags(list) {
    const e = this.el.hTags;
    while (e.children.length > list.length) e.lastChild.remove();
    while (e.children.length < list.length) { const d = document.createElement("div"); d.append(document.createElement("b"), document.createElement("span")); e.appendChild(d); }
    list.forEach(([n, t, x, y, c], i) => { const d = e.children[i], [a, b] = d.children; if (b.textContent !== n) b.textContent = n; if (a.textContent !== t) a.textContent = t; b.style.color = c; d.style.left = x.toFixed(1) + "%"; d.style.top = y.toFixed(1) + "%"; });
  }
  crewHud(head, rows, hot) {
    const e = this.el.hCrew;
    e.classList.toggle("on", !!head); if (!head) return;
    e.classList.toggle("hot", !!hot);
    while (e.children.length > rows.length + 1) e.lastChild.remove();
    while (e.children.length < rows.length + 1) { const d = document.createElement("div"); if (e.children.length) d.append(document.createElement("i"), document.createElement("b"), document.createElement("span")); e.appendChild(d); }
    if (e.firstChild.textContent !== head) e.firstChild.textContent = head;
    rows.forEach(([n, v, c, you], k) => { const d = e.children[k + 1], [i, b, s] = d.children; i.style.background = c; if (b.textContent !== n) b.textContent = n; if (s.textContent !== v) s.textContent = v; d.classList.toggle("now", !!you); });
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
    this._txt("hDist", ampm(h.clock));
    this._txt("hTime", day ? h.runs + "/21 RUNS" : "HAUL " + fmt(h.haul) + (h.lap ? "  X" + (1 + 0.5 * Math.min(8, h.lap)) : ""));
    this._txt("hSpeed", String(Math.round(h.kmh)));
    e.hSpeedBar.style.width = Math.round(Math.min(1, Math.max(0, h.speedFrac)) * 100) + "%";
    e.hSpeed.parentNode.classList.toggle("max", h.speedFrac > 0.96);
    const on = h.chain > 0;
    e.hCombo.classList.toggle("on", on); e.hCombo.classList.toggle("hot", h.chain >= 6);
    if (on) { this._txt("hMult", "x" + (h.chain + 1)); e.hComboBar.style.width = Math.round(h.comboT * 100) + "%"; }
    if (h.beacon !== null) { this._txt("hBeacon", h.beacon ? "BEACON SEND" : "BEACON OFF"); e.hBeacon.classList.toggle("on", h.beacon); }
    e.hGoal.classList.toggle("on", !!h.goal && !h.step && !h.menu);
    e.hAtt.classList.toggle("on", !!h.att);
    if (h.att) {
      const a = h.att, i = a.p >= a.at[2] ? 3 : a.p >= a.at[1] ? 2 : a.p >= a.at[0] ? 1 : 0, lo = i ? a.at[i - 1] : 0, hi = a.at[Math.min(2, i)];
      this._txt("hAttN", a.n.toUpperCase()); this._txt("hAttP", fmt(a.p)); e.hAtt.dataset.m = i;
      this._txt("hAttT", i < 3 ? MEDALS[i + 1] + " " + fmt(hi) : a.b > a.p ? "BEST " + fmt(a.b) : "GOLD");
      e.hAttBar.style.width = (i === 3 ? 100 : Math.round(Math.max(0, (a.p - lo) / (hi - lo)) * 100)) + "%";
    }
    if (h.goal) { this._txt("hGoalT", h.goal.t + " " + fmt(Math.round(h.goal.m / 10) * 10) + " M"); e.hArrow.style.transform = "rotate(" + Math.round((h.goal.a * 57.3) / 15) * 15 + "deg)"; }
    this._txt("hHint", h.hint);
    e.hStep.classList.toggle("on", !!h.step || !!h.menu); e.hStep.classList.toggle("pick", !!h.menu);
    if (h.menu) { const k = h.menu.map((o) => o.n).join(); if (this.last.step !== k) { this.last.step = k; e.hStep.innerHTML = h.menu.map((o) => "<div><kbd>" + { left: "A", right: "D", up: "W", down: "S" }[o.k] + "</kbd><span>" + o.n + "</span></div>").join(""); } }
    if (h.step) { const k = h.step.i + h.step.k; if (this.last.step !== k) { this.last.step = k; e.hStep.innerHTML = "<kbd>" + h.step.k + "</kbd><span>" + h.step.n + "</span><i>" + (h.step.i + 1) + "/" + h.step.of + "</i>"; } }
    e.hStride.classList.toggle("on", h.stride >= 0);
    if (h.stride >= 0) { e.hStride.dataset.f = h.foot === "left" ? "right" : "left"; e.hTick.style.left = Math.round(h.stride * 100) + "%"; e.hGlide.style.width = Math.round(h.glide * 100) + "%"; }
    e.hWarn.classList.toggle("on", h.slab >= 0);
    const g = h.game && !h.game.done ? h.game : null;
    e.hGame.classList.toggle("on", !!g);
    if (g) { e.hGame.dataset.m = g.m; e.hGame.dataset.f = g.foot === "left" ? "right" : "left"; e.hGameT.style.left = Math.round((g.m === "shot" ? g.x || 0 : ((g.x || 0) + 0.5) % 1) * 100) + "%"; if (g.m === "sauna") { e.hGameT.style.left = Math.round(Math.min(1, g.x) * 100) + "%"; if (e.hGame.dataset.p !== g.txt) e.hGame.dataset.p = g.txt || "0"; e.hGame.classList.toggle("red", g.x > 0.8); } }
  }
  /* A pocket trail map, drawn from the same survey as the ground. */
  map(x, d, th, W, mode) {
    const cv = this.el.hMap, cx = cv.getContext("2d"), abel = mode === "abel", K = abel ? 0.034 : 0.05, H = cv.height, ox = abel ? 560 : 380, od = abel ? 420 : 1200;
    const X = (q) => Math.round((q - ox) * K) + 0.5, Y = (q) => Math.round(H - (q - od) * K) + 0.5;
    if (this._baseFor !== mode) {
      this._baseFor = mode;
      const b = (this._base = document.createElement("canvas")); b.width = cv.width; b.height = H;
      const c = b.getContext("2d");
      const line = (P, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); P.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1])))); c.stroke(); };
      c.fillStyle = "rgba(15,24,26,0.62)"; c.fillRect(0, 0, cv.width, H);
      for (const r of W.inRuns) line(r.p, ["#7fc08f", "#86b7d8", "#eef0e8"][r.d], 1);
      for (const l of W.lifts) if (!l.tow) line([[l.x0, l.d0], [l.x1, l.d1]], "#d9683a", 1);
      c.setLineDash([2, 2]); line(W.poly.concat([W.poly[0]]), "#dcc57c", 1); c.setLineDash([]);
      if (mode !== "day") for (const r of W.m.lines) if (r.z === (abel ? "abel" : "west")) line(r.p, "#d9683a", 1);
      this._skin = () => { const g = cx; g.strokeStyle = "#a9cbd6"; g.setLineDash([1, 1]); g.beginPath(); W.skin.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke(); g.setLineDash([]); };
    }
    cx.clearRect(0, 0, cv.width, H); cx.drawImage(this._base, 0, 0);
    if (mode !== "day") this._skin();
    for (const [a, b, c] of this.dots || []) { const i = Math.floor(X(a)), j = Math.floor(Y(b)); cx.fillStyle = "#0f181a"; cx.fillRect(i - 2, j - 2, 4, 4); cx.fillStyle = c; cx.fillRect(i - 1, j - 1, 2, 2); }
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
    (this.waits || []).forEach(clearTimeout); this.waits = []; this.popAt = 0;
    this.el.hPops.textContent = ""; this.el.hToasts.textContent = ""; this.el.hPot.textContent = ""; this.last.pot = ""; this.last.step = ""; this.last.heat = ""; this.heat(0, false); this.buff(""); this.dare(null); this.bubbles([]); this.el.hGame.classList.remove("on"); this.el.hCard.classList.remove("on"); this.el.hAtt.classList.remove("on");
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
    // the reason to go again
    const gap = r.was - r.score, nr = r.near;
    e.oNext.textContent = nr && nr.q < 0.45 ? fmt(nr.by) + " OFF " + MEDALS[nr.m] + " ON " + nr.n : !rec.isBest && gap > 0 ? fmt(gap) + " OFF YOUR BEST" : r.wasD && r.dist < r.wasD && !r.stats ? fmt(r.wasD - r.dist) + " M SHORT OF YOUR FURTHEST" : rec.isBest && r.was > 0 ? "UP " + fmt(-gap) + " ON YOUR OLD BEST" : "NOW BEAT IT";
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
