/* DUSTOUT — the screen: a clock, the next three corners, and how sideways you are. Panels, pops
   and the soundtrack box are WHITEOUT's. */
import { UI, fmt } from "../whiteout/ui.js";
import { STAGES, STREETS, points, TIMES, medalT, medalP } from "./stages.js";

const KEY = "cc.dustout.v1", $ = (id) => document.getElementById(id);
export const MED = ["", "BRONZE", "SILVER", "GOLD"];
export const clock = (t) => { const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ":" + String(s).padStart(2, "0") + "." + Math.floor((t * 10) % 10); };
export const LIST = { rally: STAGES, drift: STREETS };
const KEYS = { rally: [["W", "GAS"], ["S", "BRAKE"], ["A D", "STEER"], ["SPACE", "HANDBRAKE"], ["V", "CO-DRIVER"], ["H", "SWAP TAPES"]], drift: [["W", "GAS"], ["S", "BRAKE"], ["A D", "STEER"], ["SPACE", "HANDBRAKE"], ["C", "CAMERA"], ["H", "SWAP TAPES"]] };

export class CarStore {
  constructor() { this.data = { music: 6, sfx: 7, mode: "rally", at: { rally: 0, drift: 0 }, t: {}, p: {}, runs: 0, voice: 1, cam: 0 }; try { const r = JSON.parse(localStorage.getItem(KEY) || "null"); if (r && typeof r === "object") Object.assign(this.data, r); } catch (e) {} for (const k of ["at", "t", "p"]) if (!this.data[k] || typeof this.data[k] !== "object") this.data[k] = {}; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {} }
  best(mode, id) { return this.data[mode === "rally" ? "t" : "p"][id] || null; }
  /* a stage keeps its quickest time and the splits that went with it, a street its biggest number */
  put(mode, id, v, m, sp) { const was = this.best(mode, id), better = !was || (mode === "rally" ? v < was.v : v > was.v); this.data.runs++; if (better) this.data[mode === "rally" ? "t" : "p"][id] = { v, m: Math.max(m, (was && was.m) || 0), sp }; else if (m > was.m) was.m = m; this.save(); return { better, was }; }
  ghost(id, g) { const k = "cc.dustout.g." + id; try { if (g) { localStorage.setItem(k, JSON.stringify(g)); return g; } return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  of() { return { best: 0, top: [] }; }
}

export class CarUI extends UI {
  constructor(store) { super(store); this.nc = $("hNotes"); this.info = {}; }
  screen(n) { this.screenName = n; this.root.dataset.screen = n; this.el.osdMode.textContent = n === "over" ? "STOP" : "PLAY"; this.el.osdMode.parentNode.dataset.m = n === "over" ? "stop" : "play"; if (n !== "hud") this.el.deck.classList.remove("tick"); }
  /* what is picked on the title */
  pick(mode, i, wait) {
    const S = LIST[mode][i], b = this.store.best(mode, S.id), e = this.el; for (const q of e.modes.children) q.classList.toggle("sel", q.dataset.mode === mode); this.picked = mode;
    $("stN").textContent = S.n; e.modeTxt.textContent = wait || (mode === "rally" ? S.by + ".  " + S.tip : S.town + ".  90 SECONDS, STAY SIDEWAYS"); const inf = this.info[S.id];
    e.tBest.textContent = b ? (mode === "rally" ? clock(b.v) : fmt(b.v)) + (b.m ? "  " + MED[b.m] : "") : mode === "rally" ? (inf ? "GOLD IS " + clock(inf.t * TIMES[2]) : "-") : "GOLD IS " + fmt(points(S)[2]);
    const P = $("pips"); P.textContent = ""; LIST[mode].forEach((q, k) => { const d = document.createElement("i"), r = this.store.best(mode, q.id); d.dataset.m = r ? r.m : -1; d.classList.toggle("on", k === i); P.append(d); });
    e.keysT.innerHTML = KEYS[mode].map(([k, t]) => (k === "H" ? "<li data-hop>" : "<li>") + k.split(" ").map((q) => "<kbd>" + q + "</kbd>").join("") + t + "</li>").join("");
  }
  _txt(id, v) { if (this.last[id] !== v) { this.last[id] = v; (this.el[id] || (this.el[id] = $(id))).textContent = v; } }
  drive(h) {
    const e = this.el; this._txt("hLbl", h.lbl); this._txt("hScore", h.big); this._txt("hDist", h.right); this._txt("hTime", h.sub); this._txt("hSpeed", String(Math.round(h.kmh))); this._txt("hGear", h.gear); e.hSpeedBar.style.width = Math.round(Math.min(1, h.rpm) * 20) * 5 + "%"; e.hSpeed.parentNode.classList.toggle("max", h.rpm > 0.94);
    const on = h.mult > 1; e.hCombo.classList.toggle("on", on || h.held > 0.02); e.hCombo.classList.toggle("hot", h.mult >= 5); this._txt("hMult", "x" + h.mult); e.hComboBar.style.width = Math.round(h.held * 100) + "%"; this._txt("hHint", h.hint || ""); this._txt("hWarn", h.warn || ""); e.hWarn.classList.toggle("on", !!h.warn);
    const a = $("hAng"); a.classList.toggle("on", h.ang !== null && h.ang !== undefined); if (h.ang !== null && h.ang !== undefined) { a.firstElementChild.style.transform = "rotate(" + Math.round(h.ang / 3) * 3 + "deg)"; a.classList.toggle("hot", Math.abs(h.ang) > 34); }
  }
  delta(t, x) { const d = $("hDelta"); d.textContent = t; d.dataset.k = x; d.classList.remove("on"); void d.offsetWidth; if (t) d.classList.add("on"); }
  /* the next corners, the way they get called: which way, how tight, how far */
  notes(L, s) {
    const cv = this.nc, c = cv.getContext("2d"), w = cv.width, h = cv.height, key = L.map((n) => n.i + ":" + Math.max(0, Math.round((n.s - s) / 5))).join(); if (this.last.notes === key) return; this.last.notes = key; c.clearRect(0, 0, w, h);
    let x = 0; L.forEach((n, i) => {
      const big = i === 0, z = big ? 46 : 30, y = big ? 2 : 10, col = n.jump ? "#a9cfd8" : n.hair || n.g < 3 ? "#e0603a" : n.g < 5 ? "#e8b93a" : "#9fd08c"; c.fillStyle = "#171b1c"; c.fillRect(x + 2, y + 2, z, z); c.fillStyle = col; c.fillRect(x, y, z, z); c.strokeStyle = "#171b1c"; c.fillStyle = "#171b1c"; c.lineWidth = big ? 6 : 4; c.lineJoin = "round"; const k = z / 46, X = (q) => x + q * k, Y = (q) => y + q * k;
      if (n.jump) { c.beginPath(); c.moveTo(X(5), Y(36)); c.lineTo(X(22), Y(20)); c.lineTo(X(27), Y(36)); c.lineTo(X(41), Y(36)); c.stroke(); c.beginPath(); c.moveTo(X(24), Y(6)); c.lineTo(X(40), Y(8)); c.lineTo(X(31), Y(19)); c.fill(); }
      else {
        const D = n.dir, A = n.hair ? 3.0 : [0, 2.1, 1.75, 1.35, 1, 0.66, 0.36][n.g], P = []; let px = 0, py = 0, th = 0; P.push([0, 0]); for (let j = 0; j < 14; j++) { const f = j < 4 ? 0 : A / 9; th += j < 13 ? f : 0; px += Math.sin(th) * 2.7; py += Math.cos(th) * 2.7; P.push([px, py]); }
        const mx = Math.max(...P.map((p) => p[0])), mn = Math.min(...P.map((p) => p[0])), my = Math.max(...P.map((p) => p[1])), sx = 20 - (D * (mx + mn)) / 2 + 3, sy = 23 + my / 2 - 1; c.beginPath(); P.forEach((p, j) => (j ? c.lineTo(X(sx + D * p[0]), Y(sy - p[1])) : c.moveTo(X(sx), Y(sy)))); c.stroke(); const ex = X(sx + D * px), ey = Y(sy - py), ux = D * Math.sin(th), uy = -Math.cos(th), r = 7.5 * k; c.beginPath(); c.moveTo(ex + ux * r * 1.1, ey + uy * r * 1.1); c.lineTo(ex - uy * r, ey + ux * r); c.lineTo(ex + uy * r, ey - ux * r); c.fill();
        if (big) { c.font = '20px "Jersey 10", monospace'; c.textAlign = D > 0 ? "left" : "right"; c.textBaseline = "top"; c.fillText(n.hair ? "H" : String(n.g), x + (D > 0 ? 3 : z - 3), y + 1); }
      }
      if (big) { c.font = '18px "VT323", monospace'; c.textAlign = "center"; c.textBaseline = "top"; const m = Math.max(0, Math.round((n.s - s) / 10) * 10), t = m ? m + " M" : "NOW"; c.fillStyle = "#171b1c"; c.fillText(t, x + z / 2 + 1, 51); c.fillStyle = "#f0ecdf"; c.fillText(t, x + z / 2, 50); }
      x += z + 8;
    });
  }
  /* the stage as a line on a card, or the streets round you */
  chart(g) {
    const cv = this.el.hMap, c = cv.getContext("2d"), w = cv.width, h = cv.height, car = g.car, dot = (x, y, col, s) => { c.fillStyle = "#171b1c"; c.fillRect(Math.round(x) - s / 2 - 1, Math.round(y) - s / 2 - 1, s + 2, s + 2); c.fillStyle = col; c.fillRect(Math.round(x) - s / 2, Math.round(y) - s / 2, s, s); }; c.clearRect(0, 0, w, h); c.fillStyle = "rgba(20,24,24,0.62)"; c.fillRect(0, 0, w, h);
    if (g.mode === "rally") { const L = g.W.st.L; if (this.mapFor !== L) { this.mapFor = L; let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (let i = 0; i < L.N; i++) { a = Math.min(a, L.X[i]); b = Math.max(b, L.X[i]); d = Math.min(d, L.D[i]); e = Math.max(e, L.D[i]); } const k = Math.min((w - 18) / (b - a), (h - 18) / (e - d)); this.mp = (x, y) => [w / 2 + (x - (a + b) / 2) * k, h / 2 - (y - (d + e) / 2) * k]; } const line = (i0, i1, col, lw) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); for (let i = i0; i <= i1; i += 2) { const [x, y] = this.mp(L.X[i], L.D[i]); i === i0 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); }, at = Math.min(L.N - 2, g.run.i || 0); line(0, L.N - 1, "#f0ecdf", 2); line(0, at, "#e8b93a", 2.5); for (const s of [...g.W.split, g.W.end]) dot(...this.mp(L.X[(s / 4) | 0], L.D[(s / 4) | 0]), "#d8562b", 3); if (g.gh) dot(...this.mp(g.gh.x, g.gh.d), "#9fd8dc", 3); dot(...this.mp(car.x, car.d), "#e8b93a", 5); return; }
    const R = 230, k = w / (2 * R), X = (x) => (x - car.x) * k + w / 2, Y = (d) => h / 2 - (d - car.d) * k; for (const q of g.W.world.ways) { if (q.dead || q.kind === "creek" || q.kind === "trail" || q.kind === "path") continue; c.strokeStyle = q.o.walk ? "#e8b93a" : "#b9bcb2"; c.lineWidth = q.o.walk ? 2.4 : 1; c.beginPath(); let on = false; for (let i = 0; i < q.N; i += 3) { const x = X(q.X[i]), y = Y(q.D[i]); if (x < -20 || x > w + 20 || y < -20 || y > h + 20) on = false; else if (on) c.lineTo(x, y); else { c.moveTo(x, y); on = true; } } c.stroke(); } dot(w / 2, h / 2, "#d8562b", 5);
  }
  result(r) {
    const e = this.el; e.oHead.textContent = r.head; e.over.classList.toggle("is-good", r.good); e.over.classList.toggle("is-best", r.best); $("oBestRow").firstChild.textContent = r.bestL + " "; e.oBest.textContent = r.bestT; e.oScore.textContent = r.big; e.oNext.textContent = r.next; $("oNew").textContent = r.newT || "NEW PERSONAL BEST"; $("oMed").dataset.m = r.m; $("oMed").textContent = r.m ? MED[r.m] : ""; e.stats.textContent = "";
    for (const [k, v] of r.rows) { const q = document.createElement("div"), a = document.createElement("dt"), b = document.createElement("dd"); a.textContent = k; b.textContent = v; q.append(a, b); e.stats.appendChild(q); } this.screen("over");
  }
  clearHud() { super.clearHud(); this.last.notes = ""; this.delta("", 0); const c = this.nc.getContext("2d"); c.clearRect(0, 0, this.nc.width, this.nc.height); $("hAng").classList.remove("on"); $("hCount").textContent = ""; this.last.count = ""; }
  count(t) { if (this.last.count === t) return; this.last.count = t; const e = $("hCount"); e.textContent = t; e.classList.remove("on"); void e.offsetWidth; if (t) e.classList.add("on"); }
}
