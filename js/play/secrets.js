/* Ten places that are on no map, two in each game. All made up: the real ones belong to the people who found them.
   What you have found is kept in this browser, and the shelf gives you a clue for the next. Safe to import in Node. */
const KEY = "cc.secrets.v1";
export const SECRETS = [
  { id: "runout", g: "skate", n: "THE RUNOUT GROOVE", clue: "QUEEN ELIZABETH PARK. TOP OF THE TOWN, THE BACK CORNER OF THE GRASS." },
  { id: "locked", g: "skate", n: "THE LOCKED GROOVE", clue: "WHERE THE ROAD ENDS AT CAPE SCOTT, SOMETHING IS STILL TURNING." },
  { id: "bside", g: "surf", n: "THE B-SIDE", clue: "LONG BEACH. PADDLE OUT AS FAR AS IT GOES, THEN RIGHT AS FAR AS THAT GOES." },
  { id: "deadwax", g: "surf", n: "DEAD WAX", clue: "SOMBRIO. OUT PAST THE LAST WAVE, HARD LEFT, ROUND THE ROCKS." },
  { id: "vault", g: "snow", n: "THE VAULT", clue: "MOUNT CAIN. LEAVE THE LAST RUN ON THE LEFT AND LOOK FOR GOLD IN THE TREES." },
  { id: "acetate", g: "snow", n: "THE ACETATE", clue: "MOUNT CAIN. LEAVE THE LAST RUN ON THE RIGHT, LOW DOWN, WHERE NOBODY GOES." },
  { id: "matrix", g: "bike", n: "MATRIX NUMBER", clue: "THE FOREST. OFF THE TRAIL, WHERE THE MUSIC GETS LOUDER." },
  { id: "whitelabel", g: "bike", n: "WHITE LABEL", clue: "THE FOREST. NOBODY SIGNED IT. LOOK BETWEEN TWO TRAILS, NOT ON ONE." },
  { id: "bootleg", g: "rally", n: "THE BOOTLEG", clue: "COMOX LAKE. SOMETHING GOLD BESIDE THE ROAD, PAST HALF WAY. SLOW DOWN." },
  { id: "testcut", g: "rally", n: "THE TEST CUT", clue: "DRIFT NANAIMO. SOMETHING GOLD WHERE A CAR SHOULD NOT FIT." },
];
const store = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } };
export const has = (id) => !!store()[id];
export const total = () => { const d = store(); return SECRETS.filter((s) => d[s.id]).length; };
/* True the first time. */
export function find(id) { const d = store(); if (d[id] || !SECRETS.some((s) => s.id === id)) return false; d[id] = 1; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* private window */ } return true; }
export const clue = (d = store()) => SECRETS.find((s) => !d[s.id]) || null;
export const secret = (id) => SECRETS.find((s) => s.id === id);
