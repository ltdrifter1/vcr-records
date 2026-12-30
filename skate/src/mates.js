/* The other people in your room, as bodies: a rider each in their own kit, a shadow, a name over their head and a mark on the map.
   Their movement comes from net.js through motion.js, a moment late. Nobody can bump into anybody. */

import { Matrix4, Vector3 } from "../vendor/three.min.js";
import { Rig } from "./rig.js";
import { DECKS, KITS } from "./wardrobe.js";
import { AIR, GRIND, GROUND } from "./skater.js";
import { C } from "./ui.js";
import { DRY } from "./places.js";
import { boardOf } from "./ground.js";

/* One each, in the order people turned up. */
export const COLOURS = ["#93aed0", "#d9744f", "#d8b45c", "#a9bf7c", "#c2a3b8", "#efecdf"];
const SEE = 170, HEAR = 34; // metres
const SPARKS = [[1, 0.86, 0.5], [1, 0.68, 0.3], [1, 0.95, 0.8]], DUST = [[0.72, 0.72, 0.66], [0.62, 0.64, 0.6], [0.8, 0.79, 0.72]];
const at = new Vector3(), M = new Matrix4();

class Mate {
  constructor(g, peer) {
    this.g = g;
    this.peer = peer;
    this.p = new Vector3(); // where they are drawn, the same as `raw` unless you are at sea
    this.raw = new Vector3();
    this.hold = 0; // 1 while they are being pulled along
    this.shown = false;
    this.lit = this.light = 1;
    this.shadeT = this.fxT = 0;
    this.blob = g.world.newBlob();
    this.look = "";
  }

  /* Build them the first time they can be seen, and again if they change clothes. */
  wear() {
    const { g } = this, { d, k } = this.peer.info, look = d + "/" + k + (this.twin === k ? this.col : "");
    if (this.look === look) return;
    this.look = look;
    /* Same outfit as somebody else here: this one gets the top and the hat in their own colour. */
    const base = KITS.find((q) => q.id === k), kit = this.twin === k ? { ...base, id: k + this.col, tee: this.col, hatc: this.col } : base, atlas = g.atlasFor(kit);
    if (!this.rig) this.rig = new Rig(atlas, g.rig.board.userData.deck.uniforms.map.value).addTo(g.world.scene);
    this.rig.mat.uniforms.map.value = this.rig.board.userData.mat.uniforms.map.value = atlas;
    this.rig.fit(kit);
    this.kit = kit;
    g.deckFor(DECKS.find((q) => q.id === d)).then((t) => { if (this.look === look) this.rig.board.userData.deck.uniforms.map.value = t; }).catch(() => {});
  }

  show(on) {
    if (this.shown === on) return;
    this.shown = on;
    if (this.rig) this.rig.setVisible(on);
    this.blob.visible = on;
  }

  update(dt, now) {
    const { g, peer } = this, t = peer.track, ev = t.step(dt, now), my = g.ferry.sailing ? (g.ferry.to === "island" ? 1 : 2) : 0;
    this.here = !!peer.info.a && t.live && now - t.rows[t.rows.length - 1][0] < 9000;
    this.sea = t.sea;
    if (!this.here) return this.show(false);
    /* The boat sails by moving the world, and everybody has a boat of their own. Same way at the same time: same deck. */
    this.raw.copy(t.p);
    this.pull(t, dt);
    const off = g.world.land.position, away = t.sea !== my && !!t.sea;
    this.p.copy(this.raw);
    if (my && !t.sea) this.p.add(off);
    const cam = g.cam.cam.position, d = this.p.distanceTo(cam);
    this.far = this.p.distanceTo(g.draw);
    if (away || d > SEE) return this.show(false);
    this.wear();
    this.show(d > 0.9);
    const { rig, raw } = this, loud = Math.max(0, 1 - this.far / HEAR) ** 1.5, say = (n, v, r) => { if (loud > 0.03 && g.mode !== "demo") g.sfx.play(n, v * loud, r); };
    if (ev === "ollie") say("pop", 0.6, 1.02);
    if (ev === "land") { rig.onLand(4); say("land", 0.55, 1); }
    if (ev === "bail") { rig.onBail(t); say("slam", 0.8, 1); say("clatter", 0.6, 1); if (this.far < 40) g.world.particles.emit(10, this.p, { vy: 1.8, spread: 2.2, g: 7, life: 0.5, size: 0.05, grow: 0.1, colours: DUST }); }
    if (t.state === GRIND && !this.was) say("clank", 0.55, 1);
    this.was = t.state === GRIND;
    if (t.wet) t.wet.brk = g.park.breakAt(raw, 40);
    this.suited = !!t.wet || (!!this.suited && raw.x < DRY);
    rig.change(this.suited, !!t.wet, this.suited ? g.suitFor(this.kit) : null, boardOf(t, this.suited));
    if (dt) {
      rig.beat = g.rig.beat;
      rig.update(dt, t, this.p, g.park);
      this.fxT -= dt;
      if (this.was && this.fxT <= 0 && this.far < 40) { this.fxT = 0.05; g.world.particles.emit(1, this.p, { vy: 1.4, spread: 1, g: 12, life: 0.3, size: 0.022, colours: SPARKS }); }
    }
    this.shadeT -= dt;
    if (this.shadeT <= 0) { this.shadeT = 0.2; const c = g.park.col; this.lit = c.ray(raw.x, raw.y + 0.9, raw.z, 0.05, 1, 0.02, 30, true) ? 0.6 : c.ray(raw.x, raw.y + 0.9, raw.z, -0.42, 0.74, 0.52, 30, true) ? 0.82 : 1.04; }
    this.light += (this.lit - this.light) * Math.min(1, dt * 8);
    rig.setLight(this.light);
    if (t.wet) this.blob.visible = false; else g.world.placeShadow(raw, t.f, this.blob, this.p);
  }

  /* On the back of a truck: the truck is where the timetable says it is now, so they had better be there too. */
  pull(t, dt) {
    const cars = this.g.park.traffic, c = t.tow && t.state === GROUND && cars && cars.cars[t.tow.i];
    this.hold = Math.max(0, Math.min(1, this.hold + (c ? dt : -dt) * 4));
    if (c) { this.car = c; this.side = t.tow.side; }
    if (!this.hold || !this.car) return;
    cars.behind(this.car, this.side, at);
    const h = this.g.park.col.ray(at.x, at.y + 1.1, at.z, 0, -1, 0, 2.6);
    if (h) at.y = h.y;
    if (at.distanceTo(this.raw) > 40) return;
    this.raw.lerp(at, this.hold);
    if (c) t.f.lerp(c.f, this.hold).normalize();
  }

  gone() {
    const s = this.g.world.scene;
    if (this.rig) s.remove(this.rig.root, this.rig.bodyRoot);
    s.remove(this.blob);
  }
}

export class Mates {
  constructor(g) { this.g = g; this.all = new Map(); }

  update(dt, room) {
    const now = room.now(), seats = room.seats(), worn = new Set([this.g.progress.d.kit]);
    for (const [id, m] of this.all) if (!room.peers.has(id)) { m.gone(); this.all.delete(id); }
    for (const p of [...room.peers.values()].sort((a, b) => seats.indexOf(a.id) - seats.indexOf(b.id))) {
      let m = this.all.get(p.id);
      if (!m) this.all.set(p.id, (m = new Mate(this.g, p)));
      m.col = COLOURS[seats.indexOf(p.id) % COLOURS.length];
      if (worn.has(p.info.k)) m.twin = p.info.k;
      worn.add(p.info.k);
      m.update(dt, now);
    }
  }

  clear() { for (const m of this.all.values()) m.gone(); this.all.clear(); }

  /* Names, over heads. Behind something they go faint rather than away: this is how you find each other. */
  tags(ui) {
    const { g } = this, cam = g.cam.cam, put = [];
    for (const m of this.all.values()) {
      if (!m.here || (m.sea && !m.shown) || m.far > 220) continue;
      at.copy(m.p); at.y += m.peer.track.state === AIR || m.far > 60 ? 2.3 : 2.05;
      at.applyMatrix4(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      if (at.z > 1 || Math.abs(at.x) > 1.05 || Math.abs(at.y) > 1.05) continue;
      const x = (at.x * 0.5 + 0.5) * ui.W, near = m.far < 45;
      let y = (0.5 - at.y * 0.5) * ui.H;
      const s = near ? m.peer.info.n : m.peer.info.n + "  " + Math.round(m.far / 10) * 10 + "m", a = near ? 1 : 0.8, w = ui.width(s, "ui", 10) / 2 + 3;
      for (const q of put) if (Math.abs(q.x - x) < q.w + w && Math.abs(q.y - y) < 12) y = q.y - 12; // stacked, not smeared
      put.push({ x, y, w });
      ui.text(s, x, y, { size: near ? 10 : 9, align: "center", col: m.col, out: C.ink, outW: 3, alpha: a });
      ui.arrow(x, y + 5, "d", 3, m.col);
    }
  }

  /* Someone to drop in beside: whoever is closest, somewhere they were just rolling along. */
  spot(p) {
    let best = null, bd = Infinity;
    for (const m of this.all.values()) { const s = m.here && !m.sea && m.peer.track.safe; if (!s) continue; const d = s.p.distanceTo(p); if (d < bd) { bd = d; best = { p: s.p.clone(), f: s.f.clone(), name: m.peer.info.n }; } }
    return best;
  }
}
