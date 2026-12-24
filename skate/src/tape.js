/* Input tapes: runs of [steps, buttons]. The physics is deterministic, so a tape is a replay. */

const BITS = ["left", "right", "up", "down", "jump", "flip", "grab", "grind"];

export function seeded(seed) { let s = seed % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export function playTape(runs) {
  let i = 0, left = runs.length ? runs[0][0] : 0, was = 0;
  const o = { x: 0, y: 0, jump: false, flip: false, grab: false, grind: false, jumpP: false, jumpR: false, flipP: false, grabP: false, grindP: false };
  return () => {
    while (left <= 0) { if (++i >= runs.length) return null; left = runs[i][0]; }
    left--;
    return fromMask(runs[i][1], was, o, (m) => { was = m; });
  };
}

export function fromMask(m, was, o, done) {
  const on = (b) => (m >> b) & 1, up = m & ~was, down = was & ~m;
  o.x = on(1) - on(0); o.y = on(2) - on(3);
  o.jump = !!on(4); o.flip = !!on(5); o.grab = !!on(6); o.grind = !!on(7);
  o.jumpP = !!(up & 16); o.flipP = !!(up & 32); o.grabP = !!(up & 64); o.grindP = !!(up & 128); o.jumpR = !!(down & 16);
  done(m);
  return o;
}

export { BITS };
