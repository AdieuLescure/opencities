/** Frames in one look, and how long one may take before the picture counts as slow: a little under 50 a second. */
const LOOK = 90, SLOW = 20.5;
/** How much of the sharpness is left after one step, and how many frames to wait after a step that didn't help. */
const STEP = 0.8, REST = 1200;
/** How quick a frame must be before sharpness comes back, how many such looks in a row that takes, and the most it can grow to. */
const QUICK = 17.5, CALM = 8, MOST = 64;

/**
 * Trades some sharpness for smoothness on a slow graphics chip. `frame` hears how long each frame took, and says whether `share` changed.
 * A step that makes nothing faster is taken back, because then the picture's size wasn't what took the time.
 * Once the picture has been smooth for a while, a step of sharpness returns. If that makes it slow again, it goes at once, and the next try waits twice as long, so the picture never swings back and forth. `least` is the smallest share, so the picture never turns blurry.
 */
export function steadyOf(least: number) {
  let share = 1, times: number[] = [], slow = 0, before = 0, rest = 0, calm = 0, wait = CALM, trying = false;
  return {
    get share() { return share; },
    frame(ms: number) {
      // A pause, such as a hidden tab, says nothing about the chip.
      if (!(ms > 0 && ms < 250)) return false;
      if (rest > 0) { rest--; return false; }
      if (times.push(ms) < LOOK) return false;
      // Without the slowest tenth, which are pieces of the city arriving.
      const kept = times.sort((a, b) => a - b).slice(0, LOOK * 0.9), mean = kept.reduce((a, b) => a + b, 0) / kept.length;
      times = [];
      if (before) {
        const helped = mean < before * 0.93;
        before = 0;
        if (!helped) { share = Math.min(1, share / STEP); slow = 0; rest = REST; return true; }
      }
      if (trying) {
        trying = false;
        if (mean > SLOW) { share *= STEP; wait = Math.min(MOST, wait * 2); calm = 0; return true; }
      }
      calm = share < 1 && mean < QUICK ? calm + 1 : 0;
      if (calm >= wait) { calm = slow = 0; trying = true; share = Math.min(1, share / STEP); return true; }
      slow = mean > SLOW ? slow + 1 : 0;
      if (slow < 2 || share * STEP < least - 1e-6) return false;
      before = mean; slow = 0; share *= STEP;
      return true;
    },
  };
}
