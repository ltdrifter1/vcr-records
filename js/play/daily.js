/* TODAY'S TAPE: one small job in each game, new every morning, the same for everybody. Do one to keep your run of days going, do all
   five for the full tape. Kept in this browser. Safe to import in Node. */
const KEY = "cc.daily.v1", DAY = 864e5, OFF = 7 * 3600e3; // the day turns over at midnight in BC, which is seven hours behind UTC all year now
export const today = (now = Date.now()) => Math.floor((now - OFF) / DAY);
const JOBS = {
  skate: [["score", 4000], ["score", 7000], ["combo", 2500], ["tricks", 15], ["grind", 60]],
  surf: [["waves", 2], ["waves", 3], ["wave", 1500], ["wave", 2500]],
  snow: [["score", 5000], ["score", 9000], ["score", 14000]],
  bike: [["score", 5000], ["score", 9000], ["score", 14000]],
  rally: [["drift", 2500], ["drift", 5000], ["stage", 1]],
};
const n = (v) => String(v).replace(/\B(?=(\d{3})+$)/g, ",");
const SAY = { score: (v) => "SCORE " + n(v), combo: (v) => n(v) + " IN ONE COMBO", tricks: (v) => "LAND " + v + " TRICKS", grind: (v) => "GRIND " + v + " METRES", waves: (v) => "CATCH " + v + " WAVES", wave: (v) => n(v) + " ON ONE WAVE", drift: (v) => "DRIFT FOR " + n(v), stage: () => "FINISH ANY RALLY STAGE" };
const hash = (a, b) => { let h = Math.imul(a ^ Math.imul(b + 1, 374761393), 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const jobs = (day = today()) => Object.keys(JOBS).map((g, i) => { const L = JOBS[g], [k, v] = L[Math.floor(hash(day, i) * L.length)]; return { g, k, v, t: SAY[k](v) }; });

const get = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || "null"); return d && typeof d === "object" ? d : {}; } catch (e) { return {}; } };
/* { day, jobs, done: {skate: 1}, n, row: days in a row, full: tapes finished } */
export function daily(now = Date.now(), d = get()) {
  const day = today(now), done = d.day === day ? d.done || {} : {}, L = jobs(day);
  return { day, jobs: L, done, n: L.filter((j) => done[j.g]).length, row: d.last >= day - 1 ? d.row || 0 : 0, full: d.full || 0 };
}
/* What just happened in game g, as { score: 5200, waves: 2 }. Returns the state if that finished today's job, else null. */
export function report(g, v, now = Date.now()) {
  const s = daily(now), j = s.jobs.find((q) => q.g === g); if (!j || s.done[g] || !(v[j.k] >= j.v)) return null;
  const done = { ...s.done, [g]: 1 }, d = get(), row = d.last === s.day ? s.row : s.row + 1, full = s.full + (s.jobs.every((q) => done[q.g]) ? 1 : 0);
  try { localStorage.setItem(KEY, JSON.stringify({ day: s.day, done, last: s.day, row, full })); } catch (e) { /* private window */ }
  return daily(now, { day: s.day, done, last: s.day, row, full });
}
