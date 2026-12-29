/* SHRED OR DIE — THE COMP. Every mode in the game is one event, everybody gets the same course, and it all
   adds up to one number on one board. A new one starts every Monday. Unlimited goes; your best one counts.
   No DOM in here, so it runs in Node too. The board itself is lib/comp.js, behind /api/skate-room?comp=1. */
import { STAGES, STREETS, TIMES } from "../rally/stages.js";

const WEEK = 604800e3, FROM = 374400e3; // Mondays, 08:00 UTC: one in the morning on the coast
export const week = (now = Date.now()) => Math.floor((now - FROM) / WEEK);
export const ends = (wk) => (wk + 1) * WEEK + FROM;
/* par is a good, honest run: a thousand points. Scores past it are worth less and less, so nobody wins the
   comp on one event, and time is worth more the closer you get to the edge */
export const EVENTS = [
  { id: "skate", n: "SKATE", t: "TWO MINUTES IN THE CITY", par: 20000 },
  { id: "surf", n: "SURF", t: "THREE MINUTES, SAME SEA FOR ALL", par: 4000 },
  { id: "snow", n: "SNOW", t: "TWO MINUTES ON CAIN", par: 15000 },
  { id: "bike", n: "BIKE", t: "TWO MINUTES IN CUMBERLAND", par: 15000 },
  { id: "rally", n: "RALLY", time: 1 },
  { id: "drift", n: "DRIFT", par: 45000 },
];
export const event = (id) => EVENTS.find((e) => e.id === id);
/* which road and which street: they go round */
export const course = (id, wk) => (id === "rally" ? STAGES[wk % STAGES.length] : id === "drift" ? STREETS[wk % STREETS.length] : null);
export const place = (id, wk) => { const c = course(id, wk); return !c ? event(id).t : id === "rally" ? c.n + ", AGAINST THE CLOCK" : c.n + ", " + c.town; };
export const seed = (wk) => (Math.imul(wk + 77, 2654435761) >>> 0) % 2147483647;
export const url = (id, wk) => { const c = course(id, wk); return { skate: "/skate?comp=1", surf: "/skate?surf=1&comp=1", snow: "/whiteout?comp=1&mode=day", bike: "/washout?comp=1&mode=day" }[id] || `/rally?comp=1&mode=${id}&at=${c.id}`; };
/* PAR for a stage is a silver run at it. The ideal times are baked with the stages */
export const IDEAL = { comox: 124.7, gordon: 127.2, heber: 116.5, taylor: 122.5, cain: 118.1, abranch: 117.9 };
/* a tight street is worth less to everybody, so the week it comes up a good run is still a thousand */
export const par = (id, wk) => event(id).par * ((id === "drift" && course(id, wk).k) || 1);
export function points(id, raw, wk) {
  const e = event(id); if (!e || !(raw > 0)) return 0;
  return Math.round(e.time ? 1000 * ((IDEAL[course(id, wk).id] * TIMES[1]) / raw) ** 4 : 1000 * Math.log2(1 + raw / par(id, wk)));
}
export const better = (id, a, b) => a > 0 && (!(b > 0) || (event(id).time ? a < b : a > b));
export const total = (e, wk) => EVENTS.reduce((s, q) => s + points(q.id, (e || {})[q.id], wk), 0);
/* the board: everybody who has done anything, best first. A tie goes to whoever has done more of it */
export function rank(rows, wk) {
  const L = (rows || []).map((r) => ({ ...r, p: total(r.e, wk), c: EVENTS.filter((q) => (r.e || {})[q.id] > 0).length })).filter((r) => r.p > 0).sort((a, b) => b.p - a.p || b.c - a.c || (a.k < b.k ? -1 : 1));
  L.forEach((r, i) => { r.at = i && L[i - 1].p === r.p ? L[i - 1].at : i + 1; }); return L;
}
export const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "TH" : ["TH", "ST", "ND", "RD"][n % 10] || "TH");
export const name = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
export const raw = (id, v) => { if (!(v > 0)) return "-"; if (!event(id).time) return Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); const t = Math.round(v * 10); return Math.floor(t / 600) + ":" + String(Math.floor(t / 10) % 60).padStart(2, "0") + "." + (t % 10); };
export const until = (ms) => { const h = Math.max(0, ms) / 3600e3; return h >= 48 ? Math.floor(h / 24) + " DAYS" : h >= 2 ? Math.floor(h) + " HOURS" : Math.max(1, Math.round(h * 60)) + " MINUTES"; };

const KEY = "cc.comp.v1", hex = () => { const b = new Uint8Array(12); (globalThis.crypto || { getRandomValues: (q) => q.forEach((_, i) => (q[i] = Math.random() * 256)) }).getRandomValues(b); return [...b].map((q) => q.toString(16).padStart(2, "0")).join(""); };
const home = () => (typeof location !== "undefined" && /(^|\.)(clubcopy\.shop|pages\.dev)$/.test(location.hostname) ? "https://www.clubcopy.ca" : "") + "/api/skate-room?comp=1";
export class Comp {
  constructor(o = {}) {
    this.box = o.box || { get: () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }, set: (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} } }; this.ask = o.fetch || ((u, q) => fetch(u, q)); this.now = o.now || (() => Date.now()); this.off = 0; this.rows = null; this.you = null; this.state = "asking"; this.load();
  }
  get wk() { return week(this.now() + this.off); }
  get left() { return ends(this.wk) - this.now() - this.off; }
  /* yours, from this browser. A new week is a clean sheet */
  load() { const d = this.box.get(), ok = d && typeof d === "object"; this.d = { id: ok && /^[a-f0-9]{24}$/.test(d.id) ? d.id : hex(), n: ok ? name(d.n) : "", wk: ok ? d.wk | 0 : 0, e: ok && d.e && typeof d.e === "object" ? d.e : {} }; this.roll(); }
  roll() { if (this.d.wk !== this.wk) { this.d.wk = this.wk; this.d.e = {}; this.rows = null; } }
  save() { this.box.set(this.d); }
  call(n) { this.d.n = name(n); this.save(); }
  put(id, v) { this.load(); const was = this.d.e[id] || 0, up = better(id, v, was); if (up) this.d.e[id] = event(id).time ? Math.round(v * 100) / 100 : Math.round(v); this.save(); return { up, was, now: this.d.e[id] || 0 }; }
  get total() { return total(this.d.e, this.wk); }
  next(after) { const i = EVENTS.findIndex((e) => e.id === after); for (let k = 1; k <= EVENTS.length; k++) { const e = EVENTS[(i + k) % EVENTS.length]; if (!(this.d.e[e.id] > 0)) return e; } return EVENTS[(i + 1) % EVENTS.length]; }
  /* Say what you have and hear what everybody has. Every visit says it again, so a board that has been lost fills back up */
  async sync() {
    this.roll(); const mine = this.d.n && this.total > 0, q = mine ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: this.d.id, n: this.d.n, wk: this.d.wk, e: this.d.e }) } : undefined;
    try { const r = await this.ask(home(), q), d = r.ok ? await r.json() : null; if (!d || !Array.isArray(d.all)) throw new Error("no board"); this.off = Math.abs(d.now - this.now()) > 60000 ? d.now - this.now() : 0; this.roll(); this.rows = d.wk === this.wk ? d.all : []; this.you = d.you || null; this.state = "live"; }
    catch (e) { this.state = "off"; } return this;
  }
  /* the board as it stands, with you in it whether or not it has heard yet */
  get board() { const R = (this.rows || []).filter((r) => !this.you || r.k !== this.you), me = this.total > 0 ? [{ k: this.you || "~", n: this.d.n || "YOU", e: this.d.e, me: 1 }] : []; return rank([...R, ...me], this.wk); }
  get me() { return this.board.find((r) => r.me) || null; }
}
