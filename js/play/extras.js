/* What SNOW, BIKE and RALLY share on top of their own rules: today's job (daily.js), and gold records left in places that are on no map
   (secrets.js). Watches the game from outside, once a frame, and never in the comp. */
import { SECRETS, find, has } from "./secrets.js";
import { daily, report } from "./daily.js";
import { buzz } from "./pad.js";

/* Where they are, in each game's own metres. on: which mode or stage. */
const AT = {
  vault: { on: "day", x: 1527, d: 1985, r: 5 }, acetate: { on: "day", x: 866, d: 1460, r: 5 },
  matrix: { on: "day", x: 1570, d: 770, r: 4 }, whitelabel: { on: "day", x: 836, d: 759, r: 4 },
  bootleg: { on: "comox", x: -169.4, d: 160.4, r: 6.5 }, testcut: { on: "nanaimo", x: 165, d: 36, r: 6 },
};

/* A sound system nobody took home: two stacks, a deck between them, lamps on a string, and the record. */
function camp(T) {
  const g = new T.Group(), box = (w, h, d, c, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); g.add(m); return m; };
  for (const s of [-1, 1]) {
    box(0.9, 1.7, 0.7, 0x1f2629, s * 1.9, 0.85, 0); for (const y of [0.5, 1.25]) box(0.6, 0.5, 0.04, 0x39454a, s * 1.9, y, 0.37); box(0.09, 3, 0.09, 0x5b4430, s * 2.9, 1.5, -0.4);
  }
  box(1.7, 0.8, 0.7, 0x5b4430, 0, 0.4, 0); box(1.1, 0.12, 0.6, 0x2b3336, 0, 0.86, 0);
  for (let i = 0; i <= 8; i++) { const t = i / 4 - 1; box(0.12, 0.12, 0.12, i % 2 ? 0xffd27a : 0xe08a4a, t * 2.9, 2.55 + t * t * 0.45, -0.4); }
  const disc = new T.Group(), ring = (r, c, z) => { const m = new T.Mesh(new T.CircleGeometry(r, 18), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, fog: false })); m.position.z = z; disc.add(m); };
  ring(0.62, 0xe6c35c, 0); for (const s of [-1, 1]) { ring(0.24, 0x7a2f1c, s * 0.02); ring(0.05, 0x1b1f20, s * 0.03); }
  disc.position.y = 1.9; g.add(disc); g.disc = disc; return g;
}

export class Extras {
  constructor(T, game, id) {
    this.T = T; this.g = game; this.id = id; this.t = 0; this.set = []; if (game.link.comp) return;
    const spin = (now) => { requestAnimationFrame(spin); const dt = Math.min(0.1, (now - (this.was || now)) / 1000); this.was = now; try { this.tick(dt); } catch (e) { if (!this.said) { this.said = 1; console.warn(e); } } }; requestAnimationFrame(spin);
  }
  get here() { const g = this.g; return this.id === "rally" ? (g.S && g.W && g.W.ready !== false ? g.S.id : null) : g.mode; }
  me() { const g = this.g; return this.id === "rally" ? g.car : g.st; }
  tell(t, s = 4) { this.g.link.say(t, s); }

  lay(on) {
    for (const c of this.set) this.g.scene.remove(c.m); this.set = []; this.on = on;
    for (const s of SECRETS) { const a = AT[s.id]; if (s.g !== this.id || !a || a.on !== on) continue; const m = camp(this.T); m.visible = false; this.g.scene.add(m); this.set.push({ s, a, m, near: false, y: null }); }
  }
  tick(dt) {
    const g = this.g, run = g.state === "run", W = this.id === "rally" ? g.W : g.world; if (!W || !W.heightAt) return;
    if (this.here !== this.on) this.lay(this.here);
    const p = this.me(); if (!p) return; this.t += dt;
    for (const c of this.set) {
      const far = Math.hypot(p.x - c.a.x, p.d - c.a.d); c.m.visible = far < 260; if (!c.m.visible) continue;
      if (c.y === null || (c.at = (c.at || 0) + dt) > 1) { c.at = 0; const y = W.heightAt(c.a.x, c.a.d); if (Number.isFinite(y)) c.y = y; c.m.position.set(c.a.x, c.y || 0, -c.a.d); }
      c.m.rotation.y = Math.atan2(p.x - c.a.x, -p.d + c.a.d); c.m.disc.rotation.y = this.t * 2.2; c.m.disc.position.y = 1.9 + Math.sin(this.t * 2) * 0.12; c.m.disc.visible = !has(c.s.id);
      if (!run || g.paused || has(c.s.id)) continue;
      if (far < 55 && !c.near) { c.near = true; this.tell("SOMETHING IS PLAYING, JUST OFF TO THE SIDE"); } else if (far > 120) c.near = false;
      if (far < c.a.r && find(c.s.id)) this.found(c.s);
    }
    this.day(dt, run);
  }
  found(s) {
    const g = this.g; if (g.run && typeof g.run.score === "number" && this.id !== "rally") { g.run.score += 5000; if (g.run.att) g.run.att.s0 += 5000; } // off the books for a medal
    this.tell("SECRET FOUND: " + s.n + (this.id === "rally" ? "" : "  +5,000"), 6); if (g.sfx.best) g.sfx.best(); if (g.ui.flash) g.ui.flash(0.4, 400); buzz([20, 40, 20, 40, 80]);
  }
  /* Today's job: say it at the start, and when it is done. */
  day(dt, run) {
    const g = this.g; if (run && !this.running) { const s = daily(), j = s.jobs.find((q) => q.g === this.id); if (!s.done[this.id]) this.tell("TODAY'S TAPE: " + j.t, 6); this.over = false; } this.running = run;
    if ((this.dt = (this.dt || 0) + dt) < 0.5) return; this.dt = 0; let v = null;
    if (this.id !== "rally") { if (run) v = { score: g.run.score }; }
    else if (g.state === "over" && !this.over && g.res) { this.over = true; if (g.res.good) v = g.mode === "drift" ? { drift: g.drift ? g.drift.score : 0 } : { stage: 1 }; }
    const s = v && report(this.id, v); if (s) { this.tell(s.n === 5 ? "FULL TAPE! ALL FIVE, " + s.row + (s.row > 1 ? " DAYS IN A ROW" : " DAY IN") : "TODAY'S TAPE: DONE. " + s.n + " OF 5, DAY " + s.row, 6); if (g.sfx.best) g.sfx.best(); buzz([20, 40, 60]); }
  }
}
