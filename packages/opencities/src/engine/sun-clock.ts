import { HOURS, type Hour, type Moment } from "./light.ts";

const RAD = Math.PI / 180, DAY = 864e5;
/** Where the sun stands at a moment and a spot on Earth, in degrees: `high` over the horizon, and `turn` from the north, clockwise. After the Astronomical Almanac's short formula, good to about 0.1° until 2050. The bend of light by the air, half a degree at the horizon, is left out. */
export function sunAt(time: number, latitude: number, longitude: number) {
  const d = time / DAY - 10957.5, g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d, l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, tilt = (23.439 - 3.6e-7 * d) * RAD;
  const right = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l)), down = Math.asin(Math.sin(tilt) * Math.sin(l)), here = (280.46061837 + 360.98564736629 * d + longitude) * RAD - right, lat = latitude * RAD;
  const high = Math.asin(Math.sin(lat) * Math.sin(down) + Math.cos(lat) * Math.cos(down) * Math.cos(here)), turn = Math.atan2(-Math.sin(here), Math.tan(down) * Math.cos(lat) - Math.sin(lat) * Math.cos(here));
  return { high: high / RAD, turn: ((turn / RAD) % 360 + 360) % 360, /** Before the sun is highest. */ morning: Math.sin(here) < 0 };
}

const mixed = (a: string, b: string, t: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
const between = (a: Hour, b: Hour, t: number): Hour => {
  const spot = (p: Hour["sun"], q: Hour["sun"]) => p.map((v, i) => v * (1 - t) + q[i] * t) as unknown as Hour["sun"], one = (p: number, q: number) => p * (1 - t) + q * t;
  return { sky: mixed(a.sky, b.sky, t), mid: mixed(a.mid, b.mid, t), horizon: mixed(a.horizon, b.horizon, t), storm: mixed(a.storm, b.storm, t), sun: a.sun, disc: a.disc, beam: spot(a.beam, b.beam), shade: spot(a.shade, b.shade), ground: spot(a.ground, b.ground), glare: spot(a.glare, b.glare), dark: one(a.dark, b.dark), night: one(a.night, b.night), mist: one(a.mist, b.mist) };
};
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const toward = (high: number, turn: number) => [Math.sin(turn * RAD) * Math.cos(high * RAD), Math.sin(high * RAD), -Math.cos(turn * RAD) * Math.cos(high * RAD)] as const;
/** The sun moves in steps of this many degrees, because every shadow is drawn again after each. */
const STEP = 0.5;
/** Light never comes from lower than this, or shadows would cross the whole town. */
const LOWEST = 22;

/** The light of any height of the sun, between the hours that people can choose. */
export function momentOf(time: number, latitude: number, longitude: number): Moment {
  const { high, turn, morning } = sunAt(time, latitude, longitude), low = morning ? HOURS.sunrise : HOURS.sunset;
  const h = high < 3 ? between(HOURS.night, low, ease(-11, 3, high)) : high < 20 ? between(low, HOURS.afternoon, ease(3, 20, high)) : between(HOURS.afternoon, HOURS.noon, ease(20, 50, high));
  const day = high > -4.5, up = day ? ease(-2, 3, high) : ease(-5, -9, high), from = day ? low : HOURS.night, own = (v: Hour["beam"]) => v.map((x) => x * up) as unknown as Hour["beam"], step = (v: number) => Math.round(v / STEP) * STEP;
  if (high < 3) { h.beam = own(from.beam); h.glare = own(from.glare); h.dark = from.dark * up; }
  // The moon takes the sun's place while neither of them shines.
  h.sun = day ? toward(Math.max(LOWEST, step(high)), step(turn)) : HOURS.night.sun; h.disc = day ? toward(high, turn) : HOURS.night.disc;
  h.mist = morning ? HOURS.sunrise.mist * ease(-10, -2, high) * (1 - ease(5, 18, high)) : 0;
  return { ...h, high, morning };
}

/** The moment before a day's sunrise when it starts to get light. */
export function dawnOf(time: number, latitude: number, longitude: number) {
  let t = time - (((time / DAY + longitude / 360) % 1) * DAY) + DAY / 2;
  for (let i = 0; i < 288 && sunAt(t, latitude, longitude).high > -5; i++) t -= 3e5;
  return t;
}
