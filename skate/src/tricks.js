/* The trick book. Direction keys are screen-relative: l, r, u, d and pairs.
   flip: turns are [roll, pitch, yaw] in full rotations over `time` seconds. */

export const FLIPS = {
  "": { name: "Kickflip", pts: 100, time: 0.4, turns: [1, 0, 0], up: "Double Kickflip" },
  r: { name: "Heelflip", pts: 110, time: 0.4, turns: [-1, 0, 0], up: "Double Heelflip" },
  l: { name: "Varial Kickflip", pts: 160, time: 0.45, turns: [1, 0, 0.5] },
  d: { name: "Pop Shove-It", pts: 100, time: 0.36, turns: [0, 0, 0.5], up: "360 Shove-It" },
  u: { name: "Impossible", pts: 170, time: 0.46, turns: [0, 1, 0] },
  dl: { name: "360 Flip", pts: 280, time: 0.52, turns: [1, 0, 1] },
  dr: { name: "Laser Flip", pts: 320, time: 0.54, turns: [-1, 0, -1] },
  ul: { name: "Hardflip", pts: 230, time: 0.48, turns: [1, 0.5, 0.5] },
  ur: { name: "Inward Heelflip", pts: 220, time: 0.47, turns: [-1, 0, 0.5] },
};

/* Tap the flip key again mid-flip to double it. */
export const UPGRADES = {
  "Double Kickflip": { name: "Double Kickflip", pts: 260, time: 0.62, turns: [2, 0, 0], up: "Triple Kickflip" },
  "Triple Kickflip": { name: "Triple Kickflip", pts: 480, time: 0.84, turns: [3, 0, 0] },
  "Double Heelflip": { name: "Double Heelflip", pts: 280, time: 0.62, turns: [-2, 0, 0], up: "Triple Heelflip" },
  "Triple Heelflip": { name: "Triple Heelflip", pts: 500, time: 0.84, turns: [-3, 0, 0] },
  "360 Shove-It": { name: "360 Shove-It", pts: 220, time: 0.54, turns: [0, 0, 1], up: "540 Shove-It" },
  "540 Shove-It": { name: "540 Shove-It", pts: 400, time: 0.72, turns: [0, 0, 1.5] },
};

export const GRABS = {
  "": { name: "Indy", pts: 90, rate: 300, pose: "indy" },
  l: { name: "Melon", pts: 100, rate: 310, pose: "melon" },
  r: { name: "Stalefish", pts: 120, rate: 330, pose: "stalefish" },
  u: { name: "Nosegrab", pts: 100, rate: 310, pose: "nosegrab" },
  d: { name: "Tailgrab", pts: 100, rate: 310, pose: "tailgrab" },
  ul: { name: "Method", pts: 150, rate: 380, pose: "method" },
  ur: { name: "Airwalk", pts: 180, rate: 420, pose: "airwalk" },
  dl: { name: "Benihana", pts: 170, rate: 400, pose: "benihana" },
  dr: { name: "Roastbeef", pts: 140, rate: 360, pose: "roastbeef" },
};

/* Strapped in: the board cannot leave your feet, so all of you goes. body: turns end over end, about `axis` if it is off-axis. */
export const SNOW_FLIPS = {
  "": { name: "Shifty", pts: 130, time: 0.5, turns: [0, 0, 0], pose: "shifty" },
  u: { name: "Front Flip", pts: 400, time: 0.82, turns: [0, 0, 0], body: 1, pose: "tuck" },
  d: { name: "Backflip", pts: 380, time: 0.82, turns: [0, 0, 0], body: -1, pose: "tuck" },
  l: { name: "Cork", pts: 480, time: 0.86, turns: [0, 0, 0], body: -1, axis: [0.8, 0.12, 0.6], pose: "cork" },
};
SNOW_FLIPS.r = { ...SNOW_FLIPS.l, axis: [0.8, -0.12, -0.6] };
SNOW_FLIPS.dl = SNOW_FLIPS.l; SNOW_FLIPS.dr = SNOW_FLIPS.r;
SNOW_FLIPS.ul = SNOW_FLIPS.ur = { name: "Rodeo", pts: 520, time: 0.9, turns: [0, 0, 0], body: 1, axis: [0.75, 0.3, 0.55], pose: "cork" };
/* Every grab but the two that need a foot off. */
export const SNOW_GRABS = { ...GRABS, ur: GRABS.ul, dl: GRABS.d };
export const BUTTERS = {
  "": { name: "Butter", pts: 90, rate: 180 },
  u: { name: "Nose Butter", pts: 120, rate: 210 },
};

/* Off your feet and on to your board: from a run, or from a height. */
export const DROPS = { cave: { name: "Caveman", pts: 90 }, bomb: { name: "Bomb Drop", pts: 240 } };
/* Sideways, on purpose. */
export const SLIDES = { deck: { name: "Powerslide", pts: 90, rate: 190 }, snow: { name: "Pow Slash", pts: 110, rate: 210 } };

/* along: board parallel to the rail. across: board sideways. */
export const GRINDS = {
  along: {
    "": { name: "50-50", pts: 100, rate: 190, pose: "fifty" },
    u: { name: "Nosegrind", pts: 150, rate: 230, pose: "nosegrind" },
    d: { name: "5-0", pts: 130, rate: 220, pose: "fiveo" },
    l: { name: "Smith Grind", pts: 160, rate: 240, pose: "smith" },
    r: { name: "Feeble Grind", pts: 160, rate: 240, pose: "feeble" },
    ul: { name: "Crooked Grind", pts: 180, rate: 260, pose: "crooked" },
    ur: { name: "Overcrook", pts: 190, rate: 260, pose: "crooked" },
    dl: { name: "Salad Grind", pts: 190, rate: 260, pose: "smith" },
    dr: { name: "Willy Grind", pts: 190, rate: 260, pose: "feeble" },
  },
  across: {
    "": { name: "Boardslide", pts: 120, rate: 210, pose: "boardslide" },
    u: { name: "Noseslide", pts: 150, rate: 230, pose: "noseslide" },
    d: { name: "Tailslide", pts: 170, rate: 240, pose: "tailslide" },
    l: { name: "Lipslide", pts: 170, rate: 240, pose: "boardslide" },
    r: { name: "Lipslide", pts: 170, rate: 240, pose: "boardslide" },
  },
};
for (const k of ["ul", "ur"]) GRINDS.across[k] = { name: "Nosebluntslide", pts: 260, rate: 290, pose: "noseslide" };
for (const k of ["dl", "dr"]) GRINDS.across[k] = { name: "Bluntslide", pts: 250, rate: 290, pose: "tailslide" };

export const MANUALS = {
  "": { name: "Manual", pts: 80, rate: 170 },
  u: { name: "Nose Manual", pts: 110, rate: 200 },
};

/* Flip and grab together while the meter is IN THE RED. */
export const SPECIALS = {
  "": { name: "33 1/3", pts: 1400, time: 0.95, turns: [0, 0, 4], pose: "record" },
  u: { name: "Needle Drop", pts: 1800, time: 1.0, turns: [0, 0, 0], body: 1, pose: "tuck" },
  d: { name: "The Rewind", pts: 1800, time: 1.0, turns: [0, 0, 0], body: -1, pose: "tuck" },
  l: { name: "Dubplate", pts: 1600, time: 0.95, turns: [3, 0, 1], pose: "record" },
  r: { name: "Dubplate", pts: 1600, time: 0.95, turns: [3, 0, 1], pose: "record" },
};
export const RAIL_SPECIAL = { name: "Locked Groove", pts: 1200, rate: 700, pose: "groove" };

export const REVERT = { name: "Revert", pts: 100 };
export const SKITCH = { name: "Skitch", pts: 150, rate: 70 };

/* In the water. Turns name themselves when you finish them. */
export const SURF = {
  drop: { name: "Drop In", pts: 80 },
  late: { name: "Late Drop", pts: 200 },
  bottom: { name: "Bottom Turn", pts: 90 },
  top: { name: "Top Turn", pts: 130 },
  lip: { name: "Off the Lip", pts: 190 },
  snap: { name: "Snap", pts: 260 },
  cutback: { name: "Cutback", pts: 220 },
  round: { name: "Roundhouse", pts: 340 },
  three: { name: "Layback 360", pts: 480 },
  floater: { name: "Floater", pts: 180, rate: 300 },
  punt: { name: "Punt", pts: 160 },
  drag: { name: "Hand Drag", pts: 60, rate: 70 },
  five: { name: "Hang Five", pts: 160, rate: 130 },
  ten: { name: "Hang Ten", pts: 320, rate: 210 },
  tube: { name: "Tube Ride", pts: 500, rate: 560 },
  spat: { name: "Spat Out", pts: 400 },
  sand: { name: "All the Way In", pts: 250 },
};

export function dirKey(x, y) {
  return (y > 0 ? "u" : y < 0 ? "d" : "") + (x < 0 ? "l" : x > 0 ? "r" : "");
}

/* Everything that can be found, for the trick book. */
export function allTricks() {
  const out = [];
  const add = (group, name) => { if (!out.some((t) => t.name === name)) out.push({ group, name }); };
  for (const t of Object.values(FLIPS)) add("FLIP", t.name);
  for (const t of Object.values(UPGRADES)) add("FLIP", t.name);
  for (const t of Object.values(GRABS)) add("GRAB", t.name);
  for (const t of Object.values(GRINDS.along)) add("GRIND", t.name);
  for (const t of Object.values(GRINDS.across)) add("GRIND", t.name);
  for (const t of Object.values(MANUALS)) add("GROUND", t.name);
  add("GROUND", REVERT.name);
  add("GROUND", SKITCH.name);
  for (const t of [...Object.values(SLIDES).slice(0, 1), ...Object.values(DROPS)]) add("GROUND", t.name);
  for (const t of [...Object.values(SNOW_FLIPS), ...Object.values(BUTTERS), SLIDES.snow]) add("SNOW", t.name);
  for (const t of Object.values(SURF)) add("SURF", t.name);
  for (const t of Object.values(SPECIALS)) add("SPECIAL", t.name);
  add("SPECIAL", RAIL_SPECIAL.name);
  return out;
}
