/* The rules of a battle: two minutes, one clock, best score. Nobody is in charge, so every rule has to give the same answer
   on every machine from the same facts. No DOM, no network. */

import { RUN_SECONDS } from "./config.js";

export const NOTICE = 6000; // from the call to the drop
export const LINE_UP = 3000; // of which this long at the start line
const LATE = 2500; // still counts as making the start
const OVERTIME = 18000; // a last trick can take 15 seconds; after this, stop waiting for anyone

/* battle = { id, at, by }: when it starts on the shared clock, and who called it. */
export const ends = (b) => b.at + RUN_SECONDS * 1000;
export const over = (b, now) => !b || now >= ends(b);
export const sane = (b) => !!b && typeof b === "object" && /^[a-z0-9]{4,24}$/.test(b.id) && Number.isFinite(b.at);

/* Two people can call one in the same second. The earliest wins, and the id settles a tie. */
export function pick(list, now) {
  let best = null;
  for (const b of list) if (sane(b) && !over(b, now) && b.at < now + NOTICE * 3 && (!best || b.at < best.at || (b.at === best.at && b.id < best.id))) best = b;
  return best;
}

/* Too late to line up? Then you are watching this one. */
export const missed = (b, now) => now > b.at + LATE;

/* riders: [{ id, name, battle, score, best, done, here }]. Best first. settled: nothing can change any more. */
export function standings(b, riders, now) {
  const rows = riders.filter((r) => r.battle && r.battle.id === b.id).map((r) => ({ ...r, out: !r.done && (!r.here || now > ends(b) + OVERTIME) }));
  rows.sort((x, y) => y.score - x.score || y.best - x.best || (x.id < y.id ? -1 : 1));
  rows.forEach((r, i) => { r.place = i && rows[i - 1].score === r.score ? rows[i - 1].place : i + 1; });
  return { rows, settled: now >= ends(b) && rows.every((r) => r.done || r.out) };
}

export const ordinal = (n) => n + (["TH", "ST", "ND", "RD"][n % 10 > 3 || (n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || "TH");
