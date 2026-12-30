/* DUSTOUT — where it happens. Six stages on real logging mainlines of Vancouver Island, and
   four real main streets with the road closed. Lines come from data/rally/stages.json. */
export const STAGES = [
  { id: "comox", n: "COMOX LAKE", road: "Comox Lake Mainline", near: "Cumberland", by: "CUMBERLAND", sky: "sun", tip: "FAST AND OPEN" },
  { id: "gordon", n: "GORDON RIVER", road: "Gordon River Road", near: "Port Renfrew", by: "PORT RENFREW", up: 1, sky: "rain", tip: "WET GRAVEL. BRAKE EARLY" },
  { id: "heber", n: "HEBER MAIN", road: "Heber Main", near: "Gold River", by: "GOLD RIVER", up: 1, sky: "gold", tip: "UPHILL INTO THE SUN" },
  { id: "taylor", n: "TAYLOR MAIN", road: "Taylor Main", near: "Sproat Lake", by: "SPROAT LAKE", up: 1, sky: "fog", tip: "TRUST THE NOTES" },
  { id: "cain", n: "MOUNT CAIN ROAD", road: "Mount Cain Road", near: "Mount Cain", by: "MOUNT CAIN", sky: "low", tip: "DOWN FROM THE SKI HILL" },
  { id: "abranch", n: "A BRANCH", road: "A Branch", near: "Sayward", by: "SAYWARD", sky: "night", tip: "LAMPS ON. DOWNHILL IN THE DARK" },
];
export const LEN = 3300;
/* the first one is the real village, building for building. In the other three the streets are
   real and the shopfronts are made up */
export const STREETS = [
  { id: "dunsmuir", n: "DUNSMUIR AVENUE", town: "CUMBERLAND", road: "Dunsmuir Avenue", sky: "gold" },
  { id: "ladysmith", n: "FIRST AVENUE", town: "LADYSMITH", road: "First Avenue", k: 0.5, at: [335650, 79750], sky: "dusk" },
  { id: "nanaimo", n: "COMMERCIAL STREET", town: "NANAIMO", road: "Commercial Street", k: 0.2, at: [326597, 98512], sky: "rain" },
  { id: "tofino", n: "MAIN STREET", town: "TOFINO", road: "Main Street", at: [182504, 94829], sky: "low" },
];
export const HEAT = 90; // seconds of drifting
/* bronze, silver, gold: a stage by the clock, against the time a perfect line would take; a street by points */
export const TIMES = [1.55, 1.34, 1.18];
export const POINTS = [15000, 45000, 100000]; // on a long straight street; k is how much of that a tighter one is good for
export const points = (S) => POINTS.map((p) => p * (S.k || 1));
export const medalT = (t, ideal) => { let m = 0; TIMES.forEach((k, i) => { if (t <= ideal * k) m = i + 1; }); return m; };
export const medalP = (p, S) => { let m = 0; points(S).forEach((k, i) => { if (p >= k) m = i + 1; }); return m; };

/* Where each road comes out: a way into another tape from the end of it. */
export const OUT = {
  comox: ["GRAB A BIKE: CUMBERLAND", "/washout?mode=day&go=1"],
  dunsmuir: ["GRAB A BIKE: CUMBERLAND", "/washout?mode=day&go=1"],
  cain: ["UP TO THE T-BARS: SNOW", "/whiteout?mode=day&go=1"],
  nanaimo: ["GET OUT AND SKATE: NANAIMO", "/skate?go=1&at=nanaimo"],
  tofino: ["LONG BEACH: SURF AND SKATE", "/skate?go=1&at=tofino"],
  ladysmith: ["DIRT BIKE FROM LADYSMITH", "/washout?mode=island&at=LADYSMITH&go=1"],
  gordon: ["DIRT BIKE FROM PORT RENFREW", "/washout?mode=island&at=PORT%20RENFREW&go=1"],
  heber: ["DIRT BIKE FROM GOLD RIVER", "/washout?mode=island&at=GOLD%20RIVER&go=1"],
  taylor: ["DIRT BIKE FROM PORT ALBERNI", "/washout?mode=island&at=PORT%20ALBERNI&go=1"],
  abranch: ["DIRT BIKE FROM SAYWARD", "/washout?mode=island&at=SAYWARD&go=1"],
};
