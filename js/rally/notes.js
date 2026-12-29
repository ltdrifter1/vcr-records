/* DUSTOUT — reading the road. The stage as one line, what a co-driver would write down about
   it, and how long it ought to take. No three.js, so the build script reads it the same way. */
const G = 9.81, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const STEP = 4;

/* round the corners off the survey the way land.js does, then walk it every four metres */
export function line(p, base) {
  const n = p.length / 2, X = [], D = [], at = (i, k) => p[clamp(i, 0, n - 1) * 2 + k], fine = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < 4; j++) { const t = j / 4, t2 = t * t, t3 = t2 * t, q = (k) => 0.5 * (2 * at(i, k) + (at(i + 1, k) - at(i - 1, k)) * t + (2 * at(i - 1, k) - 5 * at(i, k) + 4 * at(i + 1, k) - at(i + 2, k)) * t2 + (3 * at(i, k) - at(i - 1, k) - 3 * at(i + 1, k) + at(i + 2, k)) * t3); fine.push([q(0), q(1)]); }
  fine.push([at(n - 1, 0), at(n - 1, 1)]); let need = 0;
  for (let i = 0; i < fine.length - 1; i++) { let [x, d] = fine[i]; const [x1, d1] = fine[i + 1]; let l = Math.hypot(x1 - x, d1 - d); while (l >= need) { x += ((x1 - x) * need) / (l || 1); d += ((d1 - d) * need) / (l || 1); X.push(x); D.push(d); l = Math.hypot(x1 - x, d1 - d); need = STEP; } need -= l; }
  const N = X.length, S = X.map((_, i) => i * STEP), K = new Float64Array(N), raw = X.map((x, i) => base(x, D[i])), Y = raw.map((_, i) => { const r = Math.min(8, i, N - 1 - i); let s = 0; for (let j = i - r; j <= i + r; j++) s += raw[j]; return s / (2 * r + 1); });
  for (let i = 2; i < N - 2; i++) { const a = Math.atan2(X[i] - X[i - 2], D[i] - D[i - 2]), b = Math.atan2(X[i + 2] - X[i], D[i + 2] - D[i]); let q = b - a; q -= Math.round(q / 6.2831853) * 6.2831853; K[i] = q / (2 * STEP); }
  const Ks = K.map((_, i) => { let s = 0, c = 0; for (let j = -3; j <= 3; j++) { const w = [4, 3, 2, 1][Math.abs(j)]; s += w * (K[i + j] || 0); c += w; } return s / c; }); // the wobble in a hand-drawn line is not a corner
  return { X, D, S, Y, K: Ks, N, len: (N - 1) * STEP, near: 0,
    at(s, o = {}) { const f = clamp(s / STEP, 0, N - 1.001), i = f | 0, u = f - i; o.x = X[i] + (X[i + 1] - X[i]) * u; o.d = D[i] + (D[i + 1] - D[i]) * u; o.th = Math.atan2(X[i + 1] - X[i], D[i + 1] - D[i]); o.i = i; o.k = Ks[i]; return o; },
    /* where along it is this point, looking near where you were last time. t is metres off the middle, + is right */
    find(x, d, hint = -1, o = {}) { let b = 1e18, bi = 0, bu = 0; const a = hint < 0 ? 0 : Math.max(0, hint - 12), z = hint < 0 ? N - 2 : Math.min(N - 2, hint + 25); for (let i = a; i <= z; i++) { const ex = X[i + 1] - X[i], ed = D[i + 1] - D[i], u = clamp(((x - X[i]) * ex + (d - D[i]) * ed) / (ex * ex + ed * ed || 1), 0, 1), q = (X[i] + ex * u - x) ** 2 + (D[i] + ed * u - d) ** 2; if (q < b) { b = q; bi = i; bu = u; } } const ex = X[bi + 1] - X[bi], ed = D[bi + 1] - D[bi]; o.i = bi; o.s = (bi + bu) * STEP; o.t = Math.sqrt(b) * ((x - X[bi]) * ed - (d - D[bi]) * ex >= 0 ? 1 : -1); o.th = Math.atan2(ex, ed); return o; } };
}

/* a crest wherever the road runs straight long enough to land on. Deterministic: the same for everybody */
export function crests(L) {
  const J = []; let s = 260;
  while (s < L.len - 260) { const i = s / STEP; let k = 0; for (let j = i - 7; j < i + 22; j++) k = Math.max(k, Math.abs(L.K[j] || 0)); const fall = (L.Y[i + 14] - L.Y[i]) / (14 * STEP) - (L.Y[i] - L.Y[i - 6]) / (6 * STEP); if (k < 0.0085 && fall > -0.05) { const h = 0.62 + 0.45 * (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1; J.push({ s, h: Math.round(h * 100) / 100 }); s += 420; } else s += STEP * 2; }
  return J;
}
/* the shape of one: a long ramp, a lip, and the road falls away */
export const lift = (u, h) => (u < -18 || u > 13 ? 0 : u < 0 ? h * ((u + 18) / 18) ** 1.7 : h * Math.max(0, 1 - u / 7) ** 1.4 - (u > 5 ? 0.25 * h * Math.sin(((u - 5) / 8) * Math.PI) : 0));

/* what gets called: left or right, one (tight) to six (flat out), and what it does after */
export function notes(L, J = []) {
  const out = [], T = 0.0068, had = new Uint8Array(L.N); let i = 3;
  while (i < L.N - 3) {
    const k = L.K[i]; if (Math.abs(k) < T) { i++; continue; }
    const dir = Math.sign(k); let j = i, gap = 0, end = i, a = 0, pk = 0, pi = i; while (j < L.N - 3) { const q = L.K[j] * dir; if (q > T) { gap = 0; end = j; a += q * STEP; if (q > pk) { pk = q; pi = j; } } else if (q < -T || ++gap > 3) break; j++; }
    if (a > 0.17) { had.fill(1, Math.max(0, i - 2), end + 3); const r = 1 / pk, g = a > 2.1 && r < 26 ? 1 : r < 20 ? 1 : r < 32 ? 2 : r < 50 ? 3 : r < 76 ? 4 : r < 115 ? 5 : 6, l = (end - i + 1) * STEP; out.push({ s: i * STEP, e: end * STEP, dir, g, a, r, hair: a > 2.1 && r < 30, long: l > (g > 4 ? 90 : 62), tight: pi - i > (end - i) * 0.66 && l > 40, open: pi - i < (end - i) * 0.25 && l > 60 }); }
    i = Math.max(j, i + 1);
  }
  /* the fast ones: too wide to be a corner to the pass above, still a corner when you get there flat out. */
  for (i = 3; i < L.N - 3; i++) {
    const dir = Math.sign(L.K[i]); let j = i, a = 0, pk = 0; while (j < L.N - 3 && !had[j] && L.K[j] * dir > 0.003) { a += L.K[j] * dir * STEP; pk = Math.max(pk, L.K[j] * dir); j++; }
    if (a > 0.3 && pk > 0.0045) { const l = (j - i) * STEP; out.push({ s: i * STEP, e: (j - 1) * STEP, dir, g: 6, a, r: 1 / pk, hair: false, long: l > 90, tight: false, open: false }); }
    i = Math.max(i, j);
  }
  for (const c of J) out.push({ s: c.s, e: c.s + 14, jump: 1, h: c.h });
  out.sort((a, b) => a.s - b.s); out.forEach((n, q) => { n.i = q; const m = out[q + 1]; n.gap = m ? m.s - n.e : L.len - n.e; });
  return out;
}
const WORD = ["", "one", "two", "three", "four", "five", "six"], FAR = [400, 300, 250, 200, 180, 150, 120, 100, 80, 70, 60, 50, 40, 30];
export function say(n) {
  let t = n.jump ? "jump" : (n.hair ? "hairpin " + (n.dir < 0 ? "left" : "right") : (n.dir < 0 ? "left " : "right ") + WORD[n.g]) + (n.long ? " long" : "") + (n.tight ? " tightens" : n.open ? " opens" : "");
  if (n.gap < 26) return t + ", into"; const f = FAR.find((q) => q <= n.gap); return f ? t + ", " + f : t;
}
/* the clock against a line nobody drives: as fast as the grip goes, no mistakes */
export function speeds(L, mu = 0.8) {
  const V = new Float64Array(L.N); for (let i = 0; i < L.N; i++) V[i] = Math.min(46, Math.sqrt((mu * G) / Math.max(1e-4, Math.abs(L.K[i]))));
  V[0] = 1; for (let i = 1; i < L.N; i++) V[i] = Math.min(V[i], Math.sqrt(V[i - 1] ** 2 + 2 * STEP * Math.min(6.4, 190 / Math.max(8, V[i - 1])))); for (let i = L.N - 2; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] ** 2 + 2 * STEP * 7)); return V;
}
export const GRIP = { sun: 0.73, gold: 0.73, low: 0.73, fog: 0.73, night: 0.73, dusk: 0.73, rain: 0.63 };
export function ideal(L, S) { const V = speeds(L, GRIP[S.sky] || 0.73); let t = 0; for (let i = 1; i < L.N; i++) t += (2 * STEP) / (V[i] + V[i - 1]); return t; }
