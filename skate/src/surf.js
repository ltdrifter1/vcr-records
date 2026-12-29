/* The live surf report, in the browser. Asks the site for it, hands it to the breaks, and puts it into words.
   Every number keeps where it came from: measured, forecast, or worked out by us. */

import { BIGGEST, TYPICAL, atBeach, compass, reading } from "./swell.js";

const EVERY = 10 * 60e3, HOUR = 3600e3;
const m1 = (v) => v.toFixed(1) + " m", secs = (v) => Math.round(v) + " s";
/* BC stopped changing its clocks in March 2026 and is seven hours behind UTC all year. Said outright, because a browser that has
   not heard would give tide times an hour out. */
const at = (iso, day) => { try { return new Date(iso).toLocaleString("en-CA", { timeZone: "Etc/GMT+7", hour: "numeric", minute: "2-digit", ...(day ? { month: "short", day: "numeric" } : {}) }).replace(/\.m\./g, "m"); } catch (e) { return ""; } };
export const kmh = (ms) => Math.round(ms * 3.6) + " km/h";

export class SurfReport {
  constructor(park, get = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error("surf " + r.status); return r.json(); })) {
    this.park = park;
    this.get = get;
    this.report = null;
    this.state = "asking"; // asking | live | old | none
    this.read();
    this.tune();
  }

  read(now = Date.now()) { this.now = reading(this.report, now); }

  async ask(now = Date.now()) {
    this.asked = now;
    try { const r = await this.get("/api/skate-room?surf=1"); if (!r || typeof r !== "object" || !(r.sea || r.buoy || r.tide)) throw new Error("empty"); this.report = r; this.state = "live"; this.due = true; } catch (e) { this.state = this.report ? "old" : "none"; }
    this.read(now);
    this.fresh = true;
  }

  /* New numbers move the sea, so they wait until nobody is in it. */
  tune() { for (const b of this.park.breaks) b.tune(atBeach(this.now, b)); this.due = false; if (this.changed) this.changed(); }

  tick(sk, now = Date.now()) {
    if (now - (this.asked || 0) > EVERY) this.ask(now);
    if (this.report && now - Date.parse(this.report.at) > 6 * HOUR) { this.report = null; this.state = "none"; this.read(now); this.due = true; } // too old to call it today's surf
    if (this.due && !sk.sea) this.tune();
  }

  get live() { return this.now.live; }

  /* One line, for the card you get when you arrive. */
  line(id) {
    const b = this.park.breaks.find((q) => q.spot === id), c = b && b.c;
    return !c ? "" : (this.live ? "today: " : "usual for the month: ") + m1(c.H) + " every " + secs(c.T) + (c.wind ? ", " + c.wind : "");
  }

  words(b) {
    const c = b.c;
    return {
      name: b.name, town: b.town, size: m1(c.H), over: c.H > BIGGEST,
      swell: secs(c.T) + " from " + compass(c.dir),
      wind: c.windMs === null ? "no wind report" : c.wind === "calm" ? "calm" : kmh(c.windMs) + " " + compass(c.windDir) + ", " + c.wind,
      face: c.H < 0.4 ? "flat" : c.face,
      shape: c.H < 0.4 ? "nothing to ride" : Math.max(c.left, c.right) < 24 ? "closing out" : c.right > c.left * 1.35 ? "rights are longer" : c.left > c.right * 1.35 ? "lefts are longer" : "lefts and rights",
      tube: b.deep > 0 ? "hollow: tubes" : c.hollow > 0.3 ? "some push" : "soft",
    };
  }

  /* Every input, with who says so and when: [kind, what, value, source]. */
  rows() {
    const r = this.report, out = [];
    if (!r) {
      const m = new Date().getMonth(), name = new Date().toLocaleString("en-CA", { month: "long" });
      return [["AVERAGE", "Swell", `${m1(TYPICAL.hs[m])}, ${secs(TYPICAL.tp[m])}`, `the middle of every ${name}, 1988 to 2022, buoy 46206`], ["AVERAGE", "Tide", "mean water level", "Tofino, Canadian Hydrographic Service"], ["AVERAGE", "Water", Math.round(TYPICAL.c[m]) + " °C", "same buoy, same years"]];
    }
    const b = r.buoy, t = r.tide, s = r.sea, w = r.wind || {}, wt = r.water;
    out.push(b ? ["MEASURED", "Offshore", `${m1(b.hs)}${b.tp ? ", " + secs(b.tp) : ""}${b.dir !== null && b.dir !== undefined ? " from " + compass(b.dir) : ""}`, `La Perouse Bank buoy, ${at(b.t)}`] : ["NO DATA", "Offshore", "buoy not reporting", "La Perouse Bank buoy 46206"]);
    out.push(t ? [t.kind === "gauge" ? "MEASURED" : "FORECAST", "Tide", m1(t.m) + (t.next ? `, ${t.next.high ? "rising to" : "falling to"} ${m1(t.next.m)} at ${at(t.next.t)}` : ""), `Tofino ${t.kind === "gauge" ? "gauge" : "tide tables"}, ${at(t.t)}`] : ["NO DATA", "Tide", "using the mean level", "Tofino gauge"]);
    if (s) out.push(["FORECAST", "Swell", s.trains.slice(0, 3).map((q) => `${m1(q.h)} ${secs(q.tp)} ${compass(q.dir)}`).join(" + "), `Canada's wave model for ${at(s.t)}`]); else out.push(["NO DATA", "Swell", b ? "using the buoy alone" : "using the monthly average", "Canada's wave model"]);
    const lw = w.long || w.florencia; out.push(lw ? ["FORECAST", "Wind", ["long", "florencia"].filter((k) => w[k]).map((k) => `${k === "long" ? "Tofino" : "Ucluelet"} ${kmh(w[k].ms)} ${compass(w[k].dir)}`).join(", "), `Canada's 2.5 km weather model for ${at(lw.t)}`] : ["NO DATA", "Wind", "drawn as calm", "Canada's 2.5 km weather model"]);
    if (wt) out.push(["FORECAST", "Water", Math.round(wt.c) + " °C" + (wt.c < 12 ? ": hood, boots, gloves" : ""), "Canada's coastal ocean model"]);
    const big = this.park.breaks.some((q) => q.c.H * 1.65 > BIGGEST); // the largest of a set would be over it
    out.push(["OUR MATHS", "On the beach", "breaking height and shape" + (big ? `. In here none tops ${BIGGEST} m` : ""), "from the above, and which way each beach faces"]);
    return out;
  }

  stamp() { return this.report ? at(this.report.at, true) + " Pacific" : this.state === "asking" ? "asking the coast" : "no live report right now"; }
  get warning() { return (this.report && this.report.warning) || null; }
}
