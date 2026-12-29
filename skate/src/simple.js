/* One trick button. X, J, the pad's left button or TRICK on a phone all come through here, and what they do
   depends on where you are: near a rail or behind a truck it holds on, in the air a tap is a flip and holding it
   turns into a grab, on the flat it is a manual, and with the meter in the red it is a special. Pointing somewhere
   picks which one. It lets go of a grab for you just before you land. The separate keys still work. */

const AIR = 1, GRIND = 2;
const LET_GO = 0.17, ROOM = 0.36;
/* A special takes most of a second. Off a ramp we know the time; off the flat, only a full pop has it. */
const roomy = (sk, left) => (sk.vert ? left > 0.8 : sk.v.y > 6.2);

export function trick(o, sk, m) {
  if (o.trickP) { m.on = true; m.t = 0; }
  if (!o.trick && !o.trickP) { m.on = false; m.grab = false; return o; }
  if (!m.on) return o;
  if (sk.sea && sk.state !== AIR) return water(o, sk.sea, m);
  o.grind = true;
  if (sk.state === GRIND) { m.grab = false; if (sk.red && o.trickP) { o.flip = o.grab = o.flipP = true; } return o; }
  if (sk.state !== AIR) { m.grab = false; if (o.trickP && sk.fromVert && sk.linkT > 0) o.grabP = true; o.grindP = o.grindP || o.trickP; o.flip = true; o.flipP = o.flipP || o.trickP; return o; }
  const left = sk.timeToLand();
  if (o.trickP) {
    o.flip = o.flipP = true;
    if (sk.red && roomy(sk, left)) o.grab = o.grabP = true;
  } else if (m.grab) {
    if (left < LET_GO) m.grab = false; else o.grab = true;
  } else if (!sk.flip && !sk.grab && left > ROOM && o.trick) { m.grab = true; o.grab = o.grabP = true; }
  return o;
}

/* Surfing. Lying down it dives. Standing, it holds on beside the white water and at the top (hand drag, tube, floater),
   and out on the open face it walks to the nose. Which of the two is settled when you press, so it cannot change under you. */
function water(o, s, m) {
  if (s.mode !== "ride") m.nose = false;
  else if (o.trickP) m.nose = Math.abs(Math.sin(s.phi)) < 0.5 && s.q < 0.86 && !(s.brk.deep > 0 && s.ahead < 5.5);
  if (m.nose) { o.flip = true; o.flipP = o.flipP || o.trickP; } else { o.grind = true; o.grindP = o.grindP || o.trickP; }
  return o;
}
