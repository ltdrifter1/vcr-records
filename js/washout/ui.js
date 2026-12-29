/* WASHOUT — interface and saved scores. The panels, pops and toasts are WHITEOUT's; the
   words, the small map and the trail book are this game's. */
import { UI, fmt } from "../whiteout/ui.js";
import { MEDALS } from "../whiteout/lines.js";
import { KEYS } from "../play/link.js";
import { roadish, paved } from "./land.js";
import { BOOK, HILLS, ORDER } from "./shore.js";

const KEY = "cc.washout.v1";
const MODE_TXT = {
  day: ["39 REAL TRAILS, 2 PM TO SUNSET", [...KEYS, ["E", "SHUTTLE"], ["G", "MAP"], ["H", "SWAP TAPES"]]],
  shore: ["FROMME, SEYMOUR AND CYPRESS", [...KEYS, ["E", "VAN"], ["G", "MAP"], ["V", "E-BIKE"], ["H", "SWAP TAPES"]]],
  town: ["TAPES TO PORCHES IN THE VILLAGE", [...KEYS, ["E", "THROW"], ["G", "MAP"], ["H", "SWAP TAPES"]]],
  night: ["HOME BEFORE THE LAMP DIES", [...KEYS, ["G", "MAP"], ["L", "TRAIL BOOK"], ["H", "SWAP TAPES"]]],
  endless: ["ONE HILL, NO BOTTOM. OUTRUN THE MUD", [...KEYS, ["R", "RESTART"], ["H", "SWAP TAPES"]]],
  island: ["LOGGING ROADS. DIRT BIKE, MTB, E-BIKE", [...KEYS, ["G", "MAP"], ["V", "SWAP RIDES"], ["H", "SWAP TAPES"]]],
};
const GRADE = ["#6cbf72", "#6aa6d8", "#16191a", "#16191a"], EDGE = ["", "", "#f0ecdf", "#d9683a"];

export class BikeStore {
  constructor() { this.data = { best: 0, bestCombo: 0, bestDist: 0, runs: 0, top: [], music: 6, sfx: 7, modes: {}, lines: {}, found: {}, km: 0 }; try { const r = JSON.parse(localStorage.getItem(KEY) || "null"); if (r && typeof r === "object") Object.assign(this.data, r); } catch (e) {} for (const k of ["modes", "lines", "found"]) if (!this.data[k] || typeof this.data[k] !== "object") this.data[k] = {}; if (!Array.isArray(this.data.top)) this.data.top = []; }
  of(m) { if (!m || m === "endless") return this.data; const c = this.data.modes; if (!c[m] || !Array.isArray(c[m].top)) c[m] = { best: 0, bestCombo: 0, bestDist: 0, runs: 0, top: [] }; return c[m]; }
  line(n) { const l = this.data.lines[n]; return l && l.b >= 0 ? l : { b: 0, m: 0 }; }
  lineDone(n, pts, m) { const was = this.line(n), best = pts > was.b; this.data.lines[n] = { b: Math.max(pts, was.b), m: Math.max(m, was.m) }; this.save(); return { best }; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {} }
  record(r) { const d = this.of(r.mode), isBest = r.score > d.best; if (isBest) d.best = r.score; d.bestCombo = Math.max(d.bestCombo, r.combo); d.bestDist = Math.max(d.bestDist, r.dist); d.runs += 1; const row = { s: r.score, c: r.combo, d: Math.round(r.dist), at: Date.now() }; d.top.push(row); d.top.sort((a, b) => b.s - a.s); d.top = d.top.slice(0, 5); this.save(); return { isBest, rank: d.top.indexOf(row) }; }
}

export class BikeUI extends UI {
  toast(text, pts) { super.toast(text, pts); const b = this.el.hToasts; while (b.children.length > 3) b.firstChild.remove(); }
  pick(m) {
    this.picked = m; const e = this.el; for (const b of e.modes.children) b.classList.toggle("sel", b.dataset.mode === m);
    e.modeTxt.textContent = MODE_TXT[m][0]; e.keysT.innerHTML = MODE_TXT[m][1].map(([k, t]) => (k === "H" ? "<li data-hop>" : "<li>") + k.split(" ").map((q) => "<kbd>" + q + "</kbd>").join("") + t + "</li>").join(""); e.tBest.textContent = fmt(this.store.of(m).best);
  }
  wait(on, msg) { this.el.modeTxt.textContent = on ? "LOADING THE MAP" : msg || MODE_TXT[this.picked][0]; }
  ride(h) {
    const e = this.el; this._txt("hScore", fmt(h.score)); this._txt("hDist", this.leg || h.big); this._txt("hTime", h.sub); this._txt("hSpeed", String(Math.round(h.kmh)));
    e.hSpeedBar.style.width = Math.round(Math.min(1, Math.max(0, h.frac)) * 100) + "%"; e.hSpeed.parentNode.classList.toggle("max", h.frac > 0.93);
    const on = h.chain > 0; e.hCombo.classList.toggle("on", on); e.hCombo.classList.toggle("hot", h.chain >= 6); if (on) { this._txt("hMult", "x" + (h.chain + 1)); e.hComboBar.style.width = Math.round(h.comboT * 100) + "%"; }
    const g = h.gauge; e.hSlide.classList.toggle("on", !!g); if (g) { this._txt("hSlideL", g.l); e.hGap.style.width = Math.round(Math.max(0, Math.min(1, g.k)) * 100) + "%"; this._txt("hGapN", g.t); e.hSlide.classList.toggle("near", !!g.near); } this._txt("hWarn", g ? g.warn : ""); e.hWarn.classList.toggle("on", !!(g && g.warn));
    e.hGoal.classList.toggle("on", !!h.goal && !h.menu); if (h.goal) { this._txt("hGoalT", h.goal.t + " " + (h.goal.m > 950 ? (h.goal.m / 1000).toFixed(1) + " KM" : fmt(Math.round(h.goal.m / 10) * 10) + " M")); e.hArrow.style.transform = "rotate(" + Math.round((h.goal.a * 57.3) / 15) * 15 + "deg)"; }
    e.hAtt.classList.toggle("on", !!h.att); if (h.att) { const a = h.att, i = a.p >= a.at[2] ? 3 : a.p >= a.at[1] ? 2 : a.p >= a.at[0] ? 1 : 0, lo = i ? a.at[i - 1] : 0, hi = a.at[Math.min(2, i)]; this._txt("hAttN", a.n.toUpperCase()); this._txt("hAttP", fmt(a.p)); e.hAtt.dataset.m = i; this._txt("hAttT", i < 3 ? MEDALS[i + 1] + " " + fmt(hi) : a.b > a.p ? "BEST " + fmt(a.b) : "GOLD"); e.hAttBar.style.width = (i === 3 ? 100 : Math.round(Math.max(0, (a.p - lo) / (hi - lo)) * 100)) + "%"; }
    this._txt("hHint", h.hint); e.hStep.classList.toggle("on", !!h.menu); e.hStep.classList.toggle("pick", !!h.menu);
    if (h.menu) { const k = h.menu.map((o) => o.n).join(); if (this.last.step !== k) { this.last.step = k; e.hStep.textContent = ""; for (const o of h.menu) { const d = document.createElement("div"), b = document.createElement("kbd"), s = document.createElement("span"); b.textContent = { left: "A", right: "D", up: "W", down: "S" }[o.k]; s.textContent = o.n; d.append(b, s); if (o.g !== undefined) s.dataset.g = o.g; if (o.note) { const q = document.createElement("i"); q.textContent = o.note; d.append(q); } e.hStep.appendChild(d); } } }
  }
  _txt(id, v) { if (this.last[id] !== v) { this.last[id] = v; (this.el[id] || (this.el[id] = document.getElementById(id))).textContent = v; } }
  /* what is round you, north up */
  mini(g) {
    const cv = this.el.hMap, c = cv.getContext("2d"), w = cv.width, h = cv.height, st = g.st, isle = g.mode === "island", R = isle ? 620 : g.mode === "town" ? 300 : 380, k = w / (2 * R), X = (x) => (x - st.x) * k + w / 2, Y = (d) => h / 2 - (d - st.d) * k, W = g.world.world;
    c.clearRect(0, 0, w, h); c.fillStyle = "rgba(18,22,15,0.62)"; c.fillRect(0, 0, w, h);
    const line = (q, col, lw, dash) => { const n = Math.max(1, Math.round((isle ? 9 : 5) / q.k.st)); c.strokeStyle = col; c.lineWidth = lw; if (dash) c.setLineDash([1, 1]); c.beginPath(); let on = false; for (let i = 0; ; i = Math.min(q.N - 1, i + n)) { const x = X(q.X[i]), y = Y(q.D[i]); if (x < -12 || x > w + 12 || y < -12 || y > h + 12) on = false; else if (on) c.lineTo(x, y); else { c.moveTo(x, y); on = true; } if (i >= q.N - 1) break; } c.stroke(); if (dash) c.setLineDash([]); };
    for (const pass of [0, 1, 2]) for (const q of W.ways) { if (q.dead) continue; const kd = q.kind, p = kd === "creek" ? 0 : kd === "trail" ? 2 : 1; if (p !== pass) continue; if (kd === "creek") line(q, "#4f7f92", 1); else if (kd === "trail") line(q, q.g > 1 ? (q.g > 2 ? "#d9683a" : "#e9e6da") : GRADE[q.g], 1); else if (paved(kd)) line(q, "#b9bcb2", kd === "street" ? 1 : 1.6); else if (kd === "path") line(q, "#7f8a63", 1, true); else line(q, kd === "main" ? "#e6c35c" : "#a8895f", 1); }
    const dot = (x, d, col, s = 3) => { c.fillStyle = "#12160f"; c.fillRect(Math.round(X(x)) - s / 2 - 1, Math.round(Y(d)) - s / 2 - 1, s + 2, s + 2); c.fillStyle = col; c.fillRect(Math.round(X(x)) - s / 2, Math.round(Y(d)) - s / 2, s, s); }, u = g.run.cust; if (u && !u.sent && g.mode === "town") { const a = Math.max(-R * 0.92, Math.min(R * 0.92, u.x - st.x)), b = Math.max((-R * 0.92 * h) / w, Math.min((R * 0.92 * h) / w, u.d - st.d)); dot(st.x + a, st.d + b, "#e6c35c", 4); }
    for (const t of g.world.traffic || []) if (t.o && t.o.x) dot(t.o.x, t.o.d, "#d9683a", 2);
    const px = w / 2, py = h / 2, sn = Math.sin(st.ph), cs = Math.cos(st.ph); c.fillStyle = "#12160f"; c.beginPath(); c.arc(px, py, 4.4, 0, 7); c.fill(); c.fillStyle = "#e6c35c"; c.beginPath(); c.moveTo(px + sn * 4.4, py - cs * 4.4); c.lineTo(px - cs * 2.7 - sn * 2.8, py - sn * 2.7 + cs * 2.8); c.lineTo(px + cs * 2.7 - sn * 2.8, py + sn * 2.7 + cs * 2.8); c.fill();
  }
  /* the trail book: what you have ridden, and what is still up there */
  book(on, turn = 0) {
    if (!on) { this.screen(this.behind || "title"); this.behind = null; return; } if (!turn) this.behind = this.screenName; const e = this.el, W = this.W, shore = W && !!W.teeters; e.bkList.textContent = ""; if (!W || (!W.ready && !shore)) { e.bkSum.textContent = "LOADING THE MAP"; return this.screen("book"); }
    let sum = 0, tot = 0; const put = (t, c, v, m, g) => { const li = document.createElement("li"), a = document.createElement("span"), b = document.createElement("b"); li.className = c; if (m !== undefined) li.dataset.m = m; if (g !== undefined) li.dataset.g = g; a.textContent = t; b.textContent = v; li.append(a, b); e.bkList.appendChild(li); };
    // the Shore has a page for each mountain, whether or not you have been; Cumberland has one, by colour
    const at = shore ? (this.page = this.page && turn ? ORDER[(ORDER.indexOf(this.page) + turn + 3) % 3] : W.id) : "", pages = shore ? [[HILLS[at], BOOK[at].map(([n, g]) => ({ n, g }))]] : ["GREEN", "BLUE", "BLACK", "DOUBLE BLACK"].map((n, g) => [n, W.trails.filter((t) => t.g === g)]);
    for (const [n, P] of pages) { const L = P.sort((a, b) => a.g - b.g || a.n.localeCompare(b.n)); if (!L.length) continue; put(n, "hd", ""); for (const t of L) { tot += 3; const l = this.store.line(t.n); sum += l.m; put(t.n.toUpperCase(), "", l.b ? (l.b < 1000 ? String(l.b) : (l.b / 1000).toFixed(l.b < 9950 ? 1 : 0) + "K") : "", l.b ? l.m : -1, t.g); } }
    const D = this.store.data; if (shore) { let a = 0, b = 0; for (const h of ORDER) for (const [n] of BOOK[h]) { a += this.store.line(n).m; b += 3; } e.bkSum.textContent = "MEDALS " + sum + " OF " + tot + "   ALL " + a + " OF " + b + "   A D  NEXT PAGE"; return this.screen("book"); }
    e.bkSum.textContent = "MEDALS " + sum + " OF " + tot + "   ISLAND PLACES " + Object.keys(D.found).length + "   " + (D.km || 0).toFixed(0) + " KM"; this.screen("book");
  }
}
