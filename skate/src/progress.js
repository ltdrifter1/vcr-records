/* What the game remembers between visits. localStorage only; nothing leaves the browser. */

import { HOUSE_SCORES } from "./config.js";
import { GAPS } from "./map.js";
import { SPOTS } from "./places.js";
import { allTricks } from "./tricks.js";
import { DECKS, KITS } from "./wardrobe.js";

const KEY = "clubcopy-skate-v1";

export const TRICKS = allTricks();
export const GAP_NAMES = [...GAPS.map((g) => g.name), "Rail Transfer"];

/* live(run): run = { score, stats, combo } checked as it happens. */
export const GOALS = [
  { id: "s1", name: "Score 5,000 in a run", live: (r) => r.score >= 5000 },
  { id: "c6", name: "Land a 6-trick combo", live: (r) => r.stats.bestCount >= 6 },
  { id: "45", name: "Collect all five 45s in one run", live: (r) => r.stats.records >= 5 },
  { id: "kf", name: "Kickflip a stair set", live: (r) => !!r.flags.stairflip },
  { id: "s2", name: "Score 20,000 in a run", live: (r) => r.score >= 20000 },
  { id: "pi", name: "Grind the pipeline at the lot", live: (r) => r.stats.pipe >= 10 },
  { id: "g1", name: "Grind 150 metres in one run", live: (r) => r.stats.grind >= 150 },
  { id: "54", name: "Land a 540", live: (r) => r.flags.spin >= 540 },
  { id: "cc", name: "Bank a 10,000 point combo", live: (r) => r.stats.bestCombo >= 10000 },
  { id: "ch", name: "Clear the Channel Gap at the lot", live: (r) => !!r.stats.gaps["Channel Gap"] },
  { id: "tp", name: "Find the test pressing on the Island", live: (r) => r.stats.press },
  { id: "nv", name: "Skate over a bridge to North Van", live: (r) => !!r.flags.north },
  { id: "fe", name: "Catch the ferry", live: (r) => r.stats.ferry > 0 },
  { id: "hi", name: "Hit 75 km/h down Lonsdale", live: (r) => r.flags.hill >= 75 },
  { id: "sk", name: "Skitch 500 metres behind a truck or a van", live: (r) => r.stats.skitch >= 500 },
  { id: "wv", name: "Catch a wave at Tofino or Ucluelet", live: (r) => r.stats.waves > 0 },
  { id: "sa", name: "Ride a wave all the way to the sand", live: (r) => r.stats.sand > 0 },
  { id: "ht", name: "Hang ten", live: (r) => !!r.stats.names["Hang Ten"] },
  { id: "ex", name: "Grind the Expo Line for 90 metres", live: (r) => !!r.stats.gaps["Ride the Expo Line"] },
  { id: "sc", name: "Plaza to Cape Scott in a run", live: (r) => !!(r.timed && r.stats.spots.scott) },
  { id: "s3", name: "Score 100,000 in a run", live: (r) => r.score >= 100000 },
  { id: "al", name: "Stamp all " + SPOTS.length + " places on the map", live: (r) => SPOTS.every((s) => r.been[s.id]) },
];

const FRESH = () => ({
  v: 1, runs: 0, pb: 0, bestCombo: 0, bestComboName: "", surf: 0, longestGrind: 0, scores: [], tricks: {}, gaps: {}, spots: {}, goals: {}, owned: {}, isNew: {},
  deck: "team", kit: "day", name: "", taught: {},
  set: { music: 0.8, sfx: 0.7, sfxOn: true, crt: true, shake: true },
  lastTrack: "",
});

export class Progress {
  constructor(store) {
    this.store = store;
    this.d = FRESH();
    try {
      const raw = JSON.parse((store && store.getItem(KEY)) || "null");
      if (raw && raw.v === 1) this.d = { ...FRESH(), ...raw, set: { ...FRESH().set, ...raw.set } };
    } catch (e) { /* private mode or a corrupt save: start clean */ }
    if (!DECKS.some((k) => k.id === this.d.deck)) this.d.deck = "team";
    if (!KITS.some((k) => k.id === this.d.kit)) this.d.kit = "day";
    this.checkUnlocks();
    this.d.isNew = this.d.isNew || {};
  }

  save() { try { this.store.setItem(KEY, JSON.stringify(this.d)); } catch (e) { /* full or blocked */ } }

  clear() { const set = this.d.set; this.d = FRESH(); this.d.set = set; this.checkUnlocks(); this.d.isNew = {}; this.save(); }

  /* One thing to go for. Turns over between the first three left, so a hard one never blocks the way. */
  nextGoal() { const left = GOALS.filter((g) => !this.d.goals[g.id]); return left.length ? left[this.d.runs % Math.min(3, left.length)] : null; }

  get goalCount() { return GOALS.filter((g) => this.d.goals[g.id]).length; }
  get trickCount() { return TRICKS.filter((t) => this.d.tricks[t.name]).length; }
  get spotCount() { return SPOTS.filter((s) => this.d.spots[s.id]).length; }
  get gapCount() { return GAP_NAMES.filter((n) => this.d.gaps[n]).length; }

  /* Returns true the first time a trick or gap is ever landed. */
  learn(name, gap) {
    const book = gap ? this.d.gaps : this.d.tricks;
    const first = !book[name];
    book[name] = (book[name] || 0) + 1;
    return first;
  }

  checkGoals(run) {
    const done = [];
    for (const g of GOALS) if (!this.d.goals[g.id] && g.live(run)) { this.d.goals[g.id] = 1; done.push(g); }
    return done;
  }

  meets(how) {
    if (!how) return true;
    const d = this.d;
    return (!how.runs || d.runs >= how.runs) && (!how.score || d.pb >= how.score) && (!how.goals || this.goalCount >= how.goals)
      && (!how.tricks || this.trickCount >= how.tricks) && (!how.combo || d.bestCombo >= how.combo)
      && (!how.spots || this.spotCount >= how.spots);
  }

  checkUnlocks() {
    const out = [];
    for (const [type, list] of [["deck", DECKS], ["kit", KITS]]) for (const it of list) {
      const k = type + ":" + it.id;
      if (!this.d.owned[k] && this.meets(it.how)) { this.d.owned[k] = 1; if (it.how) { this.d.isNew[k] = 1; out.push({ type, item: it }); } }
    }
    return out;
  }

  owns(type, id) { return !!this.d.owned[type + ":" + id]; }

  /* House scores and yours in one ladder, best first. */
  table() {
    const rows = HOUSE_SCORES.map(([name, score]) => ({ name, score, house: true }));
    for (const s of this.d.scores) rows.push({ ...s, name: "YOU", house: false });
    return rows.sort((a, b) => b.score - a.score || (a.house ? 1 : -1));
  }

  nextRival(score) {
    let best = null;
    for (const [name, s] of HOUSE_SCORES) if (s > score && (!best || s < best.score)) best = { name, score: s };
    if (this.d.pb > score && (!best || this.d.pb < best.score)) best = { name: "YOUR BEST", score: this.d.pb };
    return best;
  }

  /* End of a timed run. */
  finish(score, stats, when) {
    const d = this.d;
    const pb = score > d.pb && score > 0;
    const before = d.pb;
    d.runs++;
    if (pb) d.pb = score;
    if (stats.bestCombo > d.bestCombo) { d.bestCombo = stats.bestCombo; d.bestComboName = stats.bestName; }
    d.longestGrind = Math.max(d.longestGrind, stats.longestGrind);
    const entry = { score, combo: stats.bestCombo, at: when };
    if (score > 0) { d.scores.push(entry); d.scores.sort((a, b) => b.score - a.score || b.at - a.at); d.scores.length = Math.min(d.scores.length, 10); }
    const beaten = HOUSE_SCORES.filter(([, s]) => score >= s).map(([n]) => n);
    const unlocks = this.checkUnlocks();
    this.save();
    return { pb, before, entry, beaten, unlocks };
  }
}
