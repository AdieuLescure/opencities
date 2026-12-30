/** What moves in fixed steps: where it is, and which way it faces. */
export type Moving = { x: number; z: number; turn: number };

/**
 * Moves something in steps that always last equally long, whatever the screen shows per second, so a walk or a skid ends in the same spot on every computer.
 * What is shown lies between the last two steps, so it glides. Someone else may move it in between, such as a wall that pushes, and it goes on from there.
 */
export function ticksOf(/** Seconds in one step. */ step = 1 / 120, /** After a longer pause than this many seconds, the rest is dropped. */ most = 0.12) {
  const was: Moving = { x: 0, z: 0, turn: 0 }, now: Moving = { x: 0, z: 0, turn: 0 }, out: Moving = { x: NaN, z: NaN, turn: NaN };
  let left = 0;
  return (at: Moving, dt: number, tick: (now: Moving, dt: number) => void) => {
    if (at.x !== out.x || at.z !== out.z || at.turn !== out.turn) {
      was.x = now.x = at.x; was.z = now.z = at.z; was.turn = now.turn = at.turn;
    }
    left = Math.min(left + dt, most);
    while (left >= step) { was.x = now.x; was.z = now.z; was.turn = now.turn; tick(now, step); left -= step; }
    const a = left / step;
    at.x = out.x = was.x + (now.x - was.x) * a; at.z = out.z = was.z + (now.z - was.z) * a; at.turn = out.turn = was.turn + (now.turn - was.turn) * a;
  };
}
