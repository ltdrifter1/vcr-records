/* Somebody is always daring you. One small thing at a time, about twenty seconds each, and landing one gets you the next. In a row
   they are worth more. Judged when a combo banks, so it only counts if you ride away. No DOM. */

const flip = (c) => c.kinds.has("flip"), grab = (c) => c.kinds.has("grab"), grind = (c) => c.kinds.has("grind");
const DECKS = [
  [0, "LAND ANY FLIP", flip], [0, "LAND ANY GRAB", grab], [0, "GRIND ANYTHING", grind], [0, "LINK TWO TRICKS", (c) => c.n >= 2], [0, "SPIN A 180", (c) => c.spin >= 170],
  [1, "FLIP INTO A GRIND", (c) => flip(c) && grind(c)], [1, "LINK FOUR TRICKS", (c) => c.n >= 4], [1, "SPIN A 360", (c) => c.spin >= 350], [1, "GRAB, HELD", (c) => c.tweak], [1, "MANUAL IN A COMBO", (c) => c.n >= 2 && c.kinds.has("manual")], [1, "2,000 IN ONE GO", (c) => c.pts >= 2000],
  [2, "LINK SIX TRICKS", (c) => c.n >= 6], [2, "6,000 IN ONE GO", (c) => c.pts >= 6000], [2, "TWO DIFFERENT GRINDS", (c) => c.grinds >= 2], [2, "FLIP, GRIND AND MANUAL", (c) => flip(c) && grind(c) && c.kinds.has("manual")],
  [3, "15,000 IN ONE GO", (c) => c.pts >= 15000], [3, "LINK NINE TRICKS", (c) => c.n >= 9],
];
const SNOW = [[0, "GRAB IT ON THE SNOW", grab], [0, "SPIN A 180", (c) => c.spin >= 170], [1, "SPIN A 360", (c) => c.spin >= 350], [1, "LINK THREE", (c) => c.n >= 3], [2, "4,000 IN ONE GO", (c) => c.pts >= 4000]];
const SEA = [[0, "TWO TURNS ON ONE WAVE", (c) => c.n >= 3], [0, "HIT THE LIP", (c) => c.names.has("Off the Lip") || c.names.has("Snap")], [1, "GET BARRELLED", (c) => c.names.has("Tube Ride")], [1, "SURF IT TO THE SAND", (c) => c.names.has("All the Way In")], [1, "TAKE OFF FROM THE TOP", (c) => c.names.has("Punt")], [2, "FIVE MOVES, ONE WAVE", (c) => c.n >= 6], [2, "5,000 ON ONE WAVE", (c) => c.pts >= 5000]];

export class Dares {
  /* say(what, d): "new" | "done" | "missed" */
  constructor(say, rng = Math.random) { this.say = say; this.rng = rng; this.reset(); }
  reset() { this.cur = null; this.wait = 6; this.row = 0; this.last = ""; this.on = "deck"; }

  /* where: "deck" | "snow" | "sea" | null when there is nothing to do here. busy: a combo is going, so do not call time on it. */
  step(dt, where, busy) {
    if (where !== this.on && !busy) { this.on = where; if (this.cur) { this.cur = null; this.wait = 2.5; } }
    if (!where) return;
    if (this.cur) { this.cur.t -= dt; if (this.cur.t <= 0 && !busy) { this.say("missed", this.cur); this.cur = null; this.row = 0; this.wait = 5; } return; }
    if ((this.wait -= dt) > 0 || busy) return;
    const top = Math.min(3, this.row >> 1), book = where === "sea" ? SEA : where === "snow" ? SNOW : DECKS;
    let L = book.filter((d) => d[0] <= top && d[0] >= top - 1 && d[1] !== this.last); if (!L.length) L = book.filter((d) => d[1] !== this.last);
    const d = L[Math.floor(this.rng() * L.length)];
    this.last = d[1]; this.cur = { text: d[1], test: d[2], t: where === "sea" ? 60 : 22, of: where === "sea" ? 60 : 22, pts: 300 * (d[0] + 1) };
    this.say("new", this.cur);
  }

  /* A combo came home. Returns what the dare was worth, or 0. */
  bank(d) {
    if (!this.cur) return 0;
    const it = d.combo.items, c = { n: d.combo.mult, pts: d.total, kinds: new Set(it.map((i) => i.kind)), names: new Set(it.map((i) => i.name)), grinds: new Set(it.filter((i) => i.kind === "grind").map((i) => i.name)).size, spin: Math.max(0, ...it.map((i) => +(/(\d{3,4})/.exec(i.label || i.name) || [0, 0])[1])), tweak: it.some((i) => /TWEAK/i.test(i.label || "") || (i.marks && i.marks.includes("TWEAKED")) || i.tweak) };
    if (!this.cur.test(c)) return 0;
    const pts = this.cur.pts * Math.min(5, 1 + this.row);
    this.row++; this.say("done", { ...this.cur, pts, row: this.row }); this.cur = null; this.wait = 1.6;
    return pts;
  }
}
