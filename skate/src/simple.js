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
