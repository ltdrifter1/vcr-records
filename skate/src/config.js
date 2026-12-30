/* Every number that decides how the game feels lives here. Units: metres, seconds, radians. */

export const RUN_SECONDS = 120;
export const STEP = 1 / 120;

export const TUNE = {
  gravity: 17,
  slopeGravity: 0.46, // share of gravity felt while rolling, so ramps never kill a line

  cruise: 9,
  sprint: 12.2,
  maxSpeed: 17,
  roadSpeed: 23, // what a hill can get you to
  redBoost: 1.08, // speed multiplier while IN THE RED
  pushAccel: 7.5,
  sprintAccel: 10,
  brake: 15,
  overspeedDrag: 0.3,

  turnSlow: 3.5,
  turnFast: 2.25,
  turnEase: 15,

  popMin: 4.9,
  popMax: 7.3,
  chargeTime: 0.38,
  vertPop: 0.5,
  coyote: 0.16,

  spinRate: 7.6,
  spinRateVert: 8.6,
  spinEase: 11,
  assist: 7,

  stepUp: 0.31,
  wallAngle: Math.cos((52 * Math.PI) / 180),
  launchAngle: Math.cos((38 * Math.PI) / 180),
  crestAngle: Math.cos((6.5 * Math.PI) / 180), // on a road, taken faster than crestSpeed, the top of a hill throws you
  crestSpeed: 13.5,

  landClean: (56 * Math.PI) / 180,
  landSketchy: (74 * Math.PI) / 180,

  grindReach: 1.15,
  grindReachGround: 1.35,
  grindUp: 0.95, // how far above the feet a rail may be and still catch
  grindDown: 0.85,
  grindMinSpeed: 6.2,
  grindFriction: 0.22,

  linkWindow: 0.34, // after touchdown: time left to manual, revert or hop before the combo banks

  /* No press is wasted: a trick pressed while the last one is still going, or just before take-off, waits its turn. */
  trickBuffer: 0.3,
  jumpBuffer: 0.17, // a jump let go this long before touchdown still happens
  flipRush: 1.45, // most a late flip may hurry to be caught in time
  /* Quick hop: jump within this long of touching down and the combo carries on. Each hop in a row narrows it. */
  hopWindow: 0.3,
  hopShrink: 0.8,
  manualTired: 0.08, // how much further off balance each extra manual in a combo starts

  /* Skitching: how far behind the bumper and out to the side you can be and still catch it, and where you end up. */
  towReach: 3.4,
  towSide: 1.95,
  towGap: 0.62,

  /* Powerslides: how fast you have to be going, how long before it counts, and how much of the brake you get while it lasts. */
  slideSpeed: 8.5,
  slideTime: 0.22,
  slideBrake: 0.55,

  bailTime: 1.15,
};

export const SCORE_TIERS = [
  [100000, "MASTERED LOUD"],
  [50000, "TEST PRESSING"],
  [25000, "DUBPLATE"],
  [12000, "HEAVY ROTATION"],
  [6000, "A-SIDE"],
  [2500, "B-SIDE"],
];

/* What people play with. The demo and the tests keep to the strict numbers above, so the recorded lap still lands. */
export const EASY = {
  ...TUNE,
  landClean: (64 * Math.PI) / 180,
  landSketchy: (83 * Math.PI) / 180,
  grindReach: 1.45,
  grindReachGround: 1.65,
  grindUp: 1.15,
  linkWindow: 0.44,
  hopWindow: 0.38,
  bailTime: 0.85,
  bailUp: 0.28, // press anything this soon after a slam and you are up
};

/* House scores. Fictional pressing-plant departments to chase before you are chasing yourself. */
export const HOUSE_SCORES = [
  ["THE INTERN", 4000],
  ["MAIL ROOM", 10000],
  ["SHIPPING", 22000],
  ["FRONT DESK", 45000],
  ["QUALITY CONTROL", 80000],
  ["NIGHT SHIFT", 140000],
  ["THE LATHE ROOM", 250000],
  ["LOCKED GROOVE", 500000],
];
