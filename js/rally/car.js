/* DUSTOUT — the car. Four springs, two axles and whatever grip the road has left.
   No three.js in here, so the same car can be driven in Node by scripts/test-rally.mjs.
   x is metres east, d metres north, y up. ph is the heading, + turns right. Forces are per kilo. */
export const G = 9.81;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const PI = Math.PI, TAU = PI * 2;
export const wrap = (a) => a - Math.round(a / TAU) * TAU;

/* what is under the tyres: grip, how far you can lean on it before it lets go, how much it drags */
export const SURF = {
  gravel: { mu: 0.86, B: 5.4, C: 1.3, rr: 0.32, loose: 1 },
  track: { mu: 0.78, B: 5, C: 1.3, rr: 0.5, loose: 1 },
  tar: { mu: 1.12, B: 9.5, C: 1.42, rr: 0.16, loose: 0 },
  rough: { mu: 0.62, B: 4.4, C: 1.25, rr: 2.4, loose: 1 },
};
const RALLY = { a: 1.24, b: 1.3, tw: 0.78, cg: 0.52, iz: 1.75, ip: 1.7, ir: 0.5, k: 22.3, c: 1.75, pw: 215, top: 57, split: 0.36, brake: 11.5, bias: 0.6, lock: 0.52, lockV: 0.27, vs: 11, self: 0.95, into: 0.3, held: 0.62, damp: 1.1, rear: 0.9, gears: [15, 23, 31, 39.5, 48, 58] };
const DRIFT = { ...RALLY, pw: 235, top: 42, split: 0, lock: 0.6, lockV: 0.34, vs: 13, self: 0.96, into: 0.08, held: 0.74, damp: 1.0, rear: 0.94, gears: [13, 21, 29, 36, 42] };
export const SETUP = { rally: RALLY, drift: DRIFT };

const curve = (a, s) => Math.sin(s.C * Math.atan(s.B * a));

export class Car {
  constructor(setup = "rally") { this.set(setup); this.put(0, 0, 0, 0); }
  set(n) { this.setup = n; this.P = SETUP[n]; }
  put(x, d, y, ph, v = 0) {
    Object.assign(this, { x, d, y: y + 0.5, ph, vx: Math.sin(ph) * v, vd: Math.cos(ph) * v, vy: 0, r: 0, p: 0, wp: 0, q: 0, wq: 0, st: 0, gear: 1, rpm: 0.1, shift: 0, v, vf: v, vl: 0, beta: 0, slip: 0, spin: 0, lock: 0, air: 0, down: 4, gas: 0, brk: 0, ax: 0, ay: 0, land: 0, hit: 0, sf: SURF.gravel, off: 0, slope: 0 });
    this.w = [0, 1, 2, 3].map(() => ({ x: 0, d: 0, h: y, c: 0.11, n: G / 4, s: SURF.gravel })); // front left, front right, back left, back right
    return this;
  }
  /* i: steer -1..1, gas 0..1, brake 0..1, hand 0/1. env.ground(x, d, w) puts the height in w.h and the surface in w.s */
  step(i, h, env) {
    const P = this.P, sn = Math.sin(this.ph), cs = Math.cos(this.ph), W = this.w; let vf = this.vx * sn + this.vd * cs, vl = this.vx * cs - this.vd * sn; const av = Math.abs(vf), wet = env.wet || 1;
    // --- springs: this is where the body gets its manners from
    let up = 0, tp = 0, tr = 0, down = 0; const sp = Math.sin(this.p), sq = Math.sin(this.q);
    for (let k = 0; k < 4; k++) {
      const w = W[k], fx = k < 2 ? P.a : -P.b, rx = k & 1 ? P.tw : -P.tw; w.x = this.x + sn * fx + cs * rx; w.d = this.d + cs * fx - sn * rx; env.ground(w.x, w.d, w);
      const c0 = w.c, c = (w.c = clamp(0.5 - (this.y + fx * sp - rx * sq - w.h), -0.14, 0.5)), cv = clamp((c - c0) / h, -6, 6);
      let n = 0; if (c > 0) { n = P.k * (c + 0) + P.c * cv; if (c > 0.27) n += 260 * (c - 0.27) + 3 * Math.max(0, cv); if (n < 0) n = 0; down++; } w.n += (n - w.n) * Math.min(1, h * 60); up += n; tp += n * fx; tr -= n * rx;
    }
    if (down && this.air > 0.18) { this.land = Math.max(this.land, Math.min(1, -this.vy / 7)); this.hang = this.air; } this.air = down ? 0 : this.air + h; this.down = down;
    this.vy += (up - G) * h; this.y += this.vy * h;
    const hF = (W[0].h + W[1].h) / 2, hR = (W[2].h + W[3].h) / 2, gl = (W[1].h + W[3].h - W[0].h - W[2].h) / (4 * P.tw), gf = (hF - hR) / (P.a + P.b); this.slope = gf;
    if (this.y < (hF + hR) / 2 + 0.06) { this.y = (hF + hR) / 2 + 0.06; if (this.vy < 0) this.vy = 0; }
    // --- hands and feet. Hold the wheel into the slide and the front tyres look where you are going on their own
    const beta = av > 1.5 || Math.abs(vl) > 1.5 ? Math.atan2(vl, Math.max(1.2, vf)) : 0; this.beta = beta;
    const lk = P.lockV + (P.lock - P.lockV) / (1 + (av / P.vs) ** 2), into = Math.max(0, -i.steer * Math.sign(beta)), want = clamp(i.steer * lk + (vf > 2 ? P.self * (1 - P.into * into) * beta * clamp((av - 2) / 5, 0, 1) : 0), -0.82, 0.82); this.st += clamp(want - this.st, -7.5 * h, 7.5 * h);
    const rev = vf < 0.6 && i.brake > 0 && !i.gas; this.gas += (i.gas - this.gas) * Math.min(1, h * 14); this.brk += ((rev ? 0 : i.brake) - this.brk) * Math.min(1, h * 16);
    // --- the engine: power runs out as speed comes up, and a gear change is a breath
    this.shift = Math.max(0, this.shift - h); const g = P.gears, top = g[this.gear - 1], lo = this.gear > 1 ? g[this.gear - 2] * 0.62 : 0, wv = Math.max(av, this.spin * 6 + av);
    if (!this.shift && down) { if (wv > top * 0.97 && this.gear < g.length) { this.gear++; this.shift = 0.11; } else if (av < lo && this.gear > 1) { this.gear--; this.shift = 0.07; } }
    const rp = clamp(wv / top, 0.12, 1.02); this.rpm += ((this.shift ? rp * 0.8 : down ? rp : Math.min(1.02, rp + 0.3 * this.gas)) - this.rpm) * Math.min(1, h * 18);
    let pull = this.shift ? 0 : this.gas * Math.min(13.5, P.pw / Math.max(6, av)) * (0.82 + 0.18 * Math.sin(rp * 2.6)) * clamp((P.top - av) / 6, 0, 1); if (rev) pull = -5 * i.brake * clamp((9 + vf) / 3, 0, 1);
    const slow = this.brk * P.brake * Math.sign(vf) * Math.min(1, av / 0.8), coast = (this.gas < 0.1 && !rev ? 0.9 : 0) * clamp(vf / 4, -1, 1);
    // --- tyres
    const sF = W[0].s, sR = W[2].s, Nf = W[0].n + W[1].n, Nr = W[2].n + W[3].n, muF = (Math.min(W[0].s.mu, W[1].s.mu) + Math.max(W[0].s.mu, W[1].s.mu)) / 2 * wet, muR = ((W[2].s.mu + W[3].s.mu) / 2) * wet * P.rear; this.sf = sR; this.off = (W[0].s === SURF.rough) + (W[1].s === SURF.rough) + (W[2].s === SURF.rough) + (W[3].s === SURF.rough);
    const ss = Math.sin(this.st), sc = Math.cos(this.st), fy0 = vl + P.a * this.r, wl = vf * sc + fy0 * ss, wt = -vf * ss + fy0 * sc, ry0 = vl - P.b * this.r, lowv = clamp((av + Math.abs(vl)) / 2.2, 0, 1);
    const cF = muF * Nf, cR = muR * Nr; let xF = pull * P.split - slow * P.bias, xR = pull * (1 - P.split) - slow * (1 - P.bias) - coast, yF = 0, yR = 0;
    const rF = Math.abs(xF) / (cF + 0.01), rR = Math.abs(xR) / (cR + 0.01); xF = clamp(xF, -cF, cF); xR = clamp(xR, -cR, cR);
    const eF = Math.sqrt(Math.max(0.16, 1 - Math.min(1, rF * 0.93) ** 2)), eR = Math.sqrt(Math.max(P.split ? 0.2 : 0.17, 1 - Math.min(1, rR * 0.93) ** 2));
    yF = -cF * eF * curve(Math.atan2(wt, Math.max(2.4, Math.abs(wl))), sF) * lowv; yR = -cR * eR * curve(Math.atan2(ry0, Math.max(2.4, av)), sR) * lowv;
    this.lock = 0; if (i.hand && av + Math.abs(ry0) > 0.4) { const vv = Math.hypot(vf, ry0), mk = cR * 0.82; xR = (-mk * vf) / vv; yR = (-mk * ry0) / vv; this.lock = 1; }
    this.spin += (clamp(Math.max(rF, rR) - 0.98, 0, 1.6) * (pull > 0 ? 1 : 0) - this.spin) * Math.min(1, h * 9);
    // --- add it up
    const drag = 0.00085 * vf * av + ((sF.rr + sR.rr) / 2) * clamp(vf / 1.5, -1, 1) * (down / 4), hill = down ? G * Math.min(1, up / G) : 0;
    const fx = xF * sc - yF * ss + xR - drag - hill * gf * 0.8, fy = yF * sc + xF * ss + yR - hill * gl * 0.55 - ((sF.rr + sR.rr) / 2) * 0.35 * clamp(vl / 2, -1, 1) * (down / 4);
    this.ax = fx; this.ay = fy; vf += (fx + this.r * vl) * h; vl += (fy - this.r * vf) * h;
    const over = Math.abs(beta) - P.held, spun = over > 0 && !i.hand && vf > 0 ? over * 11 * Math.sign(beta) * clamp(av / 8, 0, 1) - (this.r * Math.sign(-beta) > 0 ? this.r * 2.2 : 0) : 0; // catches it before it goes all the way round
    this.r += ((P.a * (yF * sc + xF * ss) - P.b * yR) / P.iz - this.r * P.damp * (down ? 1 : 0.1) + spun) * h; if (av < 1.2 && down) this.r *= 1 - Math.min(1, h * 4 * (1.2 - av));
    this.ph = wrap(this.ph + this.r * h); const s2 = Math.sin(this.ph), c2 = Math.cos(this.ph); this.vx = s2 * vf + c2 * vl; this.vd = c2 * vf - s2 * vl; this.x += this.vx * h; this.d += this.vd * h;
    // --- the body leans on its springs
    this.wp += ((tp + (xF + xR) * P.cg) / P.ip - this.wp * 0.4) * h; this.wq += ((tr - (yF + yR) * P.cg) / P.ir - this.wq * 0.8) * h; this.p = clamp(this.p + this.wp * h, -0.6, 0.6); this.q = clamp(this.q + this.wq * h, -0.5, 0.5);
    if (!down) { this.wp *= 1 - h * 0.7; this.wq *= 1 - h * 1.5; }
    if (!i.gas && !rev && Math.abs(vf) < 0.35 && Math.abs(vl) < 0.4 && down) { this.vx *= 1 - h * 8; this.vd *= 1 - h * 8; this.r *= 1 - h * 8; }
    this.v = Math.hypot(this.vx, this.vd); this.vf = vf; this.vl = vl; this.slip = this.v > 3 && down ? clamp(Math.abs(beta) * 1.6 + this.lock * 0.6 + this.spin * 0.35, 0, 1.4) : this.spin * 0.6;
  }
}
