/* What is under you decides what you ride. Hard ground is a skateboard, snow is a snowboard, the sea is a surfboard
   (surfer.js) and sand is your own two feet with the board under your arm. A combo comes with you from one to the next,
   for as long as you can keep running. No DOM and no drawing. `sk` is the Skater; `sk.ride` is one of the names below,
   or null when they have just been put somewhere and nobody has looked down yet. */

import { GROUND } from "./skater.js";

export const DECK = "deck", FOOT = "foot", SNOW = "snow";

export const WALK = {
  stroll: 4.2, run: 7.6, accel: 17, // m/s
  slow: 2.4, // coming off a road at speed you run it out, not stop dead
  stop: 15,
  turn: 4.4, turnRun: 3.1,
  hop: 4.4, leap: 5.9, // how high a jump, with nothing on your feet
  carry: 4, // seconds a combo lasts with the board under your arm
  tired: 0.7, // and how much less each time after that
  bomb: 1, // metres down on to a board that make it a bomb drop
  unstrap: 0.55, // seconds off the snow before the snowboard comes off: long enough to cross a ledge or a rail
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (x, y, t) => x + (y - x) * t;

/* What this ground is for, going the way they are going. */
export function suits(sk, surf) {
  const up = sk.f.y;
  if (surf.ride === FOOT) return FOOT;
  /* Nobody rides a snowboard up a hill. Out of speed, or already walking: carry it. */
  if (surf.ride === SNOW) return sk.ride === FOOT ? (up > 0.03 ? FOOT : SNOW) : up > 0.07 && sk.speed < 4.5 ? FOOT : SNOW;
  /* Nor a skateboard up a flight of stairs. */
  if (surf.id === "stairs" && sk.ride === FOOT && up > 0.05) return FOOT;
  return DECK;
}

/* Once a step on the ground: look down. */
export function underfoot(sk, dt) {
  if (sk.state !== GROUND || !sk.surf || sk.tow || sk.sea) return;
  const to = suits(sk, sk.surf);
  sk.off = sk.ride === SNOW && to === DECK ? sk.off + dt : 0;
  sk.swapT += dt;
  if (to === sk.ride || (sk.off > 0 && sk.off < WALK.unstrap)) return;
  /* On and off a snowboard takes a moment, so a bump in the piste does not have them at it all day. */
  if (sk.surf.ride === SNOW && sk.ride && sk.swapT < 0.4) return;
  swap(sk, to);
}

export function swap(sk, to) {
  const from = sk.ride;
  if (from === to) return;
  sk.ride = to; sk.off = 0; sk.swapT = 0;
  if (!from) return;
  sk.arm = to === FOOT ? from : null;
  if (sk.manual) { sk.manual = null; sk.linkT = 0.01; sk.emit("manualEnd"); }
  sk.slideT = 0;
  if (to === FOOT) { sk.fakie = false; sk.revertT = 0; sk.want = null; }
  if (sk.linkT > 0) sk.linkT = from === FOOT ? Math.max(sk.linkT, 0.5) : carry(sk);
  sk.emit("swap", { from, to });
}

/* How long they have to get the combo to somewhere that will take it. */
export function carry(sk) { return (sk.linkMax = sk.carry * WALK.tired ** sk.carries++); }

/* One step on foot. Space jumps. Hold grind by a log and the board goes down on it. */
export function stepFoot(sk, dt, inp) {
  sk.groundT += dt;
  if (sk.linkT > 0 && (sk.linkT -= dt) <= 0) sk.rest();
  sk.pushing = false; sk.revertT = 0;
  sk.turn += (inp.x - sk.turn) * (1 - Math.exp(-16 * dt));
  if (Math.abs(sk.turn) > 0.001) sk.f.applyAxisAngle(sk.n, -sk.turn * lerp(WALK.turn, WALK.turnRun, clamp(sk.speed / WALK.run, 0, 1)) * dt);
  const go = sk.freeze || inp.y < 0 ? 0 : (inp.y > 0 ? WALK.run : WALK.stroll) * (1 - 0.6 * Math.max(0, sk.f.y));
  if (sk.speed < go) sk.speed = Math.min(go, sk.speed + WALK.accel * dt);
  else sk.speed = Math.max(go, sk.speed - (go ? (sk.speed - go) * WALK.slow + 2 : WALK.stop) * dt);
  if ((inp.grind || sk.grindBuf > 0) && sk.speed > 2 && sk.tryGrind(inp, true)) return;
  if (sk.charging && inp.jumpR) return leap(sk);
  if (!inp.jump) sk.charging = false;
  sk.move(dt);
  sk.unstick(dt, inp);
  sk.mark(dt);
}

function leap(sk) {
  const k = clamp(sk.charge / 0.38, 0, 1);
  sk.charging = false;
  sk.v.copy(sk.f).multiplyScalar(sk.speed);
  sk.v.y = Math.max(0, sk.v.y) + lerp(WALK.hop, WALK.leap, k);
  sk.leaveGround(null);
  sk.emit("leap", k);
}

/* What is on screen under them, or under their arm: the same for you and for everybody else in the room. */
export const boardOf = (sk, suited) => (sk.wet ? "surf" : sk.ride === SNOW || (sk.ride === FOOT && sk.arm === SNOW) ? "snow" : sk.ride === FOOT && suited ? "surf" : "deck");
