/* Keeping up on a slow phone. The 3D is already drawn small; what costs is the last pass, over every pixel on the glass. If frames are
   coming late, draw that at fewer pixels. It only ever steps down, so it never flickers between two looks. */
const STEPS = [2, 1.5, 1.25, 1], SLOW = 1 / 45;
let at = 0, t = 0, n = 0, rest = 3;
export const dpr = () => Math.min(globalThis.devicePixelRatio || 1, STEPS[at]);
/* Call once a frame with the real time since the last one. True when the size has changed and the game should resize. */
export function pace(dt) {
  if (!(dt > 0) || dt > 0.25) { t = n = 0; return false; } // a tab coming back, not a slow phone
  if (rest > 0) { rest -= dt; return false; }
  t += dt; n++; if (t < 2) return false;
  const slow = t / n > SLOW; t = n = 0; if (!slow || dpr() <= 1) return false;
  const was = dpr(); while (at < STEPS.length - 1 && dpr() === was) at++;
  rest = 2; return dpr() !== was;
}
