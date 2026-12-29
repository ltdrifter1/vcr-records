/* WASHOUT — the map. The whole island from orbit with every road on it, or the trail
   network; go anywhere on the first, take the shuttle to anything on the second. */
import { paved } from "./land.js";
import { medalAt, MEDALS } from "../whiteout/lines.js";
import { fmt } from "../whiteout/ui.js";
import { HILLS, ORDER } from "./shore.js";

const cap = (s) => String(s).toUpperCase(), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LV = ["GREEN", "BLUE", "BLACK", "DOUBLE BLACK"], COL = ["#6cbf72", "#6aa6d8", "#f0ecdf", "#d9683a"];
const SEA = "#23343c", PXM = 160, MW = 2400, MH = 1820; // the island picture: metres to a pixel, and its size

export class Atlas {
  constructor(g) {
    this.g = g; this.held = {}; const $ = (id) => document.getElementById(id); this.cv = $("atlasCv"); this.c = this.cv.getContext("2d"); this.el = { t: $("atT"), s: $("atS"), k: $("atK"), go: $("atGo") };
    this.z = 1; this.x = this.d = 0; this.i = -1; this.sel = null;
    window.addEventListener("keyup", (e) => { delete this.held[e.code]; }); window.addEventListener("blur", () => { this.held = {}; });
    const cv = this.cv, at = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * cv.width, ((e.clientY - r.top) / r.height) * cv.height]; };
    let drag = null;
    cv.addEventListener("pointerdown", (e) => { const [x, y] = at(e); drag = { x, y, m: 0 }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => { const [x, y] = at(e); if (drag) { drag.m += Math.abs(x - drag.x) + Math.abs(y - drag.y); if (drag.m > 5) { this.x -= (x - drag.x) / this.k; this.d += (y - drag.y) / this.k; this.sel = null; } drag.x = x; drag.y = y; } this.mx = x; this.my = y; this.mouse = true; });
    cv.addEventListener("pointerup", (e) => { const d = drag; drag = null; if (!d || d.m > 5) return; const [x, y] = at(e); this.mx = x; this.my = y; this._point(x, y); this.go(); });
    cv.addEventListener("pointerleave", () => { this.mouse = false; });
    cv.addEventListener("wheel", (e) => { e.preventDefault(); this._zoom(Math.exp(-e.deltaY * 0.0014), ...at(e)); }, { passive: false });
    $("atClose").addEventListener("click", () => this.close()); this.el.go.addEventListener("click", () => this.go());
  }
  get isle() { return this.g.mode === "island"; }
  get shore() { return this.g.mode === "shore"; }
  /* the mountain on the page, which need not be the one you are on */
  get C() { return this.shore ? this.g._hillAt(this.hill || this.g.hillId) : this.g.cumb; }
  /* one canvas pixel is one pixel of the tape */
  size() { const r = this.cv.getBoundingClientRect(); if (!r.width) return; const u = parseFloat(getComputedStyle(document.body).getPropertyValue("--u")) || 3, q = this.isle ? 0.5 : 1; this.cv.width = Math.max(80, Math.round(r.width / (u * q))); this.cv.height = Math.max(60, Math.round(r.height / (u * q))); }
  get min() { return this.isle ? Math.min(this.cv.width / 384000, this.cv.height / 291200) : Math.min(this.cv.width / (this.C.W + 100), this.cv.height / (this.C.L + 100)); }
  get k() { return this.min * this.z; }
  open() {
    const g = this.g, st = g.st, run = g.run; if (run.phase !== "ride" || st.crash > 0) return; this.held = {}; g.keys = {}; g.pressed = {}; g.sfx.hush(); g.sfx.ui(); g.ui.screen("atlas"); this.size();
    this.hill = g.hillId;
    if (this.isle && !this.im) { this.im = new Image(); this.im.src = "/data/washout/island/map.webp?v=1"; }
    const [ox, od] = this.isle ? [g.isle.ox, g.isle.od] : [0, 0]; this.x = st.x + ox; this.d = st.d + od; this.z = this.isle ? 7 : 1.6; this.sel = null; this.i = -1; this.mouse = false; this.last = "";
    this.el.t.textContent = this.isle ? "VANCOUVER ISLAND" : this.C.title;
    this.el.k.innerHTML = (this.isle ? [["WASD", "MOVE"], ["+ -", "ZOOM"], ["TAB", "NEXT TOWN"], ["ENTER", "GO THERE"], ["G", "BACK"]] : this.shore ? [["WASD", "MOVE"], ["+ -", "ZOOM"], ["TAB", "NEXT HILL"], ["ENTER", "VAN"], ["G", "BACK"]] : g.mode === "day" ? [["WASD", "MOVE"], ["+ -", "ZOOM"], ["ENTER", "SHUTTLE"], ["G", "BACK"]] : [["WASD", "MOVE"], ["+ -", "ZOOM"], ["G", "BACK"]]).map(([k, t]) => "<li><kbd>" + k + "</kbd>" + t + "</li>").join("");
  }
  close() { this.held = {}; this.g.sfx.ui(); this.g.ui.screen("hud"); this.g.last = performance.now(); }
  key(code) {
    if (code === "KeyG" || code === "Escape" || code === "KeyP") return this.close();
    if (/^(Key[WASD]|Arrow|Equal|Minus|NumpadAdd|NumpadSubtract)/.test(code)) { this.held[code] = 1; this.mouse = false; if (!/Equal|Minus|Numpad/.test(code)) this.sel = null; return; }
    if (code === "Tab" && this.isle) { const L = this.g.isle.m.starts; this.i = (this.i + 1) % L.length; const s = L[this.i]; this.x = s.x; this.d = s.d; this.z = Math.max(this.z, 6); this.sel = { n: s.n, sub: s.r, x: s.x, d: s.d }; this.mouse = false; this.g.sfx.ui(); }
    if (code === "Tab" && this.shore) this._next();
    if (code === "Enter" || code === "NumpadEnter" || code === "Space") this.go();
  }
  /* turn the page */
  _next() { const h = ORDER[(ORDER.indexOf(this.hill) + 1) % 3], g = this.g; g.sfx.ui(); this.el.t.textContent = "LOADING"; g._hillAt(h).load().then(() => { if (g.ui.screenName !== "atlas") return; this.hill = h; const W = this.C; W.group.visible = W === g.world; this.sel = null; this.z = 1.2; this.x = W === g.world ? g.st.x : W.W / 2; this.d = W === g.world ? g.st.d : W.L / 2; this.el.t.textContent = HILLS[h]; }).catch(() => { this.el.t.textContent = HILLS[this.hill]; }); }
  _zoom(f, mx = this.cv.width / 2, my = this.cv.height / 2) { const w = this.cv.width / 2, h = this.cv.height / 2, a = this.x + (mx - w) / this.k, b = this.d - (my - h) / this.k; this.z = clamp(this.z * f, 1, this.isle ? 40 : 14); this.x = a - (mx - w) / this.k; this.d = b + (my - h) / this.k; }
  /* what is under the crosshair, or the mouse */
  _point(px, py) {
    const g = this.g, X = this.x + (px - this.cv.width / 2) / this.k, D = this.d - (py - this.cv.height / 2) / this.k, near = 12 / this.k;
    if (this.isle) {
      let b = null, m = near; for (const p of [...g.isle.m.starts, ...g.isle.m.places]) { const q = Math.hypot(p.x - X, p.d - D); if (q < m && (p.r === undefined || p.t === undefined || this._shown(p))) { m = q; b = p; } }
      const on = g.isle.have.has(g.isle.key(Math.floor(X / 8000), Math.floor(D / 8000))); this.sel = b ? { n: b.n, sub: b.t === undefined ? b.r : b.t === 3 ? "LAKE" : "", x: b.x, d: b.d } : on ? { n: "", x: X, d: D } : null;
    } else { let b = null, m = near * near; for (const w of this.C.trails) for (let i = 0; i < w.N; i += 3) { const q = (w.X[i] - X) ** 2 + (w.D[i] - D) ** 2; if (q < m) { m = q; b = w; } } this.sel = b ? { w: b, n: b.n } : null; }
    return this.sel;
  }
  _shown(p) { return this.z > [0, 3, 7, 3][p.t]; }
  go() {
    const g = this.g, s = this.sel; if (!s) return; if (this.isle) { this.close(); g._travel(s.x, s.d, s.n || ""); return; }
    if ((g.mode !== "day" && !this.shore) || !s.w) return; this.close(); if (this.shore) g._goHill(this.hill, s.n); else g._goTrail(s.w);
  }
  draw(dt) {
    const g = this.g, H = this.held, c = this.c, w = this.cv.width, h = this.cv.height, v = (110 * dt) / this.k; const on = (...a) => a.some((k) => H[k]);
    if (on("KeyA", "ArrowLeft")) this.x -= v; if (on("KeyD", "ArrowRight")) this.x += v; if (on("KeyW", "ArrowUp")) this.d += v; if (on("KeyS", "ArrowDown")) this.d -= v; if (on("Equal", "NumpadAdd")) this._zoom(Math.exp(dt * 1.7)); if (on("Minus", "NumpadSubtract")) this._zoom(Math.exp(-dt * 1.7));
    const [mw, mh] = this.isle ? [384000, 291200] : [this.C.W, this.C.L]; this.x = clamp(this.x, 0, mw); this.d = clamp(this.d, 0, mh);
    if (this.mouse) this._point(this.mx, this.my); else if (!this.sel || this.i < 0) this._point(w / 2, h / 2);
    c.imageSmoothingEnabled = false; c.fillStyle = this.isle ? SEA : "#26321f"; c.fillRect(0, 0, w, h); const k = this.k, X = (x) => (x - this.x) * k + w / 2, Y = (d) => h / 2 - (d - this.d) * k;
    c.font = (this.isle ? 26 : 14) + "px VT323, monospace"; c.textBaseline = "middle"; if (this.isle) this._island(c, X, Y, k, w, h); else this._trails(c, X, Y, k, w, h);
    const st = g.st, [ox, od] = this.isle ? [g.isle.ox, g.isle.od] : [0, 0], px = X(st.x + ox), py = Y(st.d + od), S = this.isle ? 2 : 1, sn = Math.sin(st.ph) * S, cs = Math.cos(st.ph) * S; // you
    if (!this.shore || this.C === g.world) { c.fillStyle = "#12160f"; c.beginPath(); c.arc(px, py, 7 * S, 0, 7); c.fill(); c.fillStyle = "#e6c35c"; c.beginPath(); c.moveTo(px + sn * 6, py - cs * 6); c.lineTo(px - cs * 4 - sn * 4, py - sn * 4 + cs * 4); c.lineTo(px + cs * 4 - sn * 4, py + sn * 4 + cs * 4); c.fill(); }
    if (!this.mouse) { c.strokeStyle = "#f0ecdf"; c.lineWidth = S; const m = 6 * S, a = w / 2, b = h / 2; c.beginPath(); for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(a + p * m, b + q * m); c.lineTo(a + p * m * 2, b + q * m * 2); } c.stroke(); }
    const s = this.sel; let t = "", go = false;
    if (this.isle) { const D = g.store.data.found || {}; t = s ? (s.n ? cap(s.n) + (s.sub ? "   " + cap(s.sub) : "") : "NEAREST ROAD TO HERE") + "   " + (Math.hypot(s.x - st.x - ox, s.d - st.d - od) / 1000).toFixed(0) + " KM AWAY" : "OPEN WATER"; go = !!s; this._say("PLACES " + Object.keys(D).length + " OF " + g.isle.m.places.length, t, go, "RIDE HERE"); }
    else { if (s) { const l = g.store.line(s.n); t = cap(s.n) + "   " + LV[s.w.g] + (s.w.est ? " (EST.)" : "") + "   " + fmt(Math.round(s.w.len / 10) * 10) + " M   " + (l.m ? MEDALS[l.m] + " " + fmt(l.b) : "BRONZE AT " + fmt(medalAt(s.w.len)[0])); } else t = "POINT AT A TRAIL"; go = !!s && (g.mode === "day" || this.shore); this._say(this.C.title + this.C.trails.length, t, go, this.shore ? "VAN" : "SHUTTLE"); }
  }
  _say(a, t, go, b) { const k = a + t + go; if (this.last === k) return; this.last = k; this.el.s.textContent = t; this.el.go.hidden = !go; this.el.go.firstChild.textContent = b; }
  _tag(c, t, x, y, col, o = 1) { const S = this.isle ? 2 : 1; c.fillStyle = "#12160f"; c.fillText(t, x + S, y + S); c.fillStyle = col; c.globalAlpha = o; c.fillText(t, x, y); c.globalAlpha = 1; }
  _island(c, X, Y, k, w, h) {
    const g = this.g, I = g.isle, D = g.store.data.found || {}; if (this.im && this.im.complete && this.im.naturalWidth) c.drawImage(this.im, X(0), Y(MH * PXM), MW * PXM * k, MH * PXM * k); else this._tag(c, "LOADING THE MAP", w / 2 - 90, h / 2 + 50, "#f0ecdf");
    const used = [], fits = (x, y, n) => { for (const u of used) if (Math.abs(u[1] - y) < 24 && x < u[0] + u[2] && u[0] < x + n) return false; used.push([x, y, n]); return true; };
    const put = (p, t, col, r) => { const x = X(p.x), y = Y(p.d); if (x < -20 || x > w + 20 || y < -20 || y > h + 20) return; c.fillStyle = "#12160f"; c.fillRect(x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4); c.fillStyle = col; c.fillRect(x - r, y - r, r * 2, r * 2); const n = c.measureText(t).width; if (fits(x + 10, y, n)) this._tag(c, t, x + 10, y, col); };
    for (const s of I.m.starts) put(s, s.n, "#e6c35c", 4); const st = new Set(I.m.starts.map((s) => s.n)); for (const p of I.m.places) if (this._shown(p) && !st.has(cap(p.n))) put(p, D[p.n] ? cap(p.n) : p.t === 0 || this.z > 12 ? cap(p.n) : "?", D[p.n] ? "#b9cf8e" : p.t === 3 ? "#9cc4cf" : "#d8d4c4", 3);
  }
  _trails(c, X, Y, k, w, h) {
    const g = this.g, C = this.C, S = this.sel && this.sel.w, poly = (P, col) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < P.length; i += 2) i ? c.lineTo(X(P[i]), Y(P[i + 1])) : c.moveTo(X(P[0]), Y(P[1])); c.fill(); };
    for (const q of C.waters) poly(q.P, "#3f6470"); if (this.z > 2.4) { c.fillStyle = "#5d5a4b"; for (const b of C.B) { const x = X(b.x), y = Y(b.d); if (x > -9 && x < w + 9 && y > -9 && y < h + 9) c.fillRect(x - b.hx * k, y - b.hd * k, Math.max(1, b.hx * 2 * k), Math.max(1, b.hd * 2 * k)); } }
    const line = (q, col, lw) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); const n = Math.max(1, Math.round(3 / (q.k.st * Math.min(1, this.z / 3)))); for (let i = 0; ; i = Math.min(q.N - 1, i + n)) { i ? c.lineTo(X(q.X[i]), Y(q.D[i])) : c.moveTo(X(q.X[0]), Y(q.D[0])); if (i >= q.N - 1) break; } c.stroke(); };
    for (const q of C.world.ways) if (q.kind === "creek") line(q, "#3f6470", 1); for (const q of C.world.ways) if (q.kind === "path") line(q, "#4c5a3a", 1); for (const q of C.world.ways) if (paved(q.kind)) line(q, "#a5a596", Math.max(1, 5 * k)); else if (q.kind === "track" || q.kind === "alley") line(q, "#8a7450", 1);
    for (const q of C.trails) { if (q === S) continue; line(q, "#12160f", 3); line(q, COL[q.g], 1); } if (S) { line(S, "#12160f", 5); line(S, "#e6c35c", 3); }
    const used = [], fits = (x, y, n) => { for (const u of used) if (Math.abs(u[1] - y) < 12 && x < u[0] + u[2] && u[0] < x + n) return false; used.push([x, y, n]); return true; };
    if (this.z > 1.5) for (const q of S ? [S, ...C.trails.filter((t) => t !== S)] : C.trails) { const m = q.N >> 1, l = g.store.line(q.n).m, x = X(q.X[m]) + 4, y = Y(q.D[m]); if (x > -60 && x < w && y > 0 && y < h && (q === S || this.z > 3.2 || q.len > 700) && fits(x, y, c.measureText(cap(q.n)).width)) this._tag(c, cap(q.n), x, y, q === S ? "#e6c35c" : l ? ["", "#d9925a", "#c9dbe2", "#e6c35c"][l] : "#f0ecdf", q === S ? 1 : 0.9); }
    this._tag(c, C.home.n, X(C.home.x) - 26, Y(C.home.d), "#e6c35c");
  }
}
