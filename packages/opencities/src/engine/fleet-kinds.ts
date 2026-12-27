/** Half the length and width without mirrors, and the full height, in meters. */
export type Kind = {
  body: "saloon" | "hatchback" | "pickup" | "offroad" | "bus";
  across: number; along: number; long: number; wide: number; tall: number;
  /** From the middle to each axle, and the wheel's radius. */
  front: number; rear: number; wheel: number;
};

const kind = (body: Kind["body"], across: number, along: number, length: number, width: number, height: number, front: number, rear: number, wheel: number): Kind =>
  ({ body, across, along, long: length / 2, wide: width / 2, tall: height * along, front: front * along, rear: rear * along, wheel: wheel * along });

export const KINDS: Kind[] = [
  kind("saloon", 0.97, 1, 4.6, 1.85, 1.54, 1.455, 1.411, 0.305),
  kind("hatchback", 0.99, 1.13, 4.55, 1.85, 1.59, 1.212, 1.335, 0.325),
  kind("hatchback", 0.92, 1, 4.05, 1.75, 1.59, 1.212, 1.335, 0.325),
  kind("pickup", 0.95, 1, 5.75, 2.05, 1.89, 1.925, 1.683, 0.428),
  kind("offroad", 0.92, 0.97, 4.75, 2.05, 2.1, 1.712, 1.571, 0.456),
  kind("bus", 1, 0.97, 11.8, 2.6, 3.61, 3.12, 2.75, 0.576),
];

/** Jetpack City's typical mix, leaving out trucks and emergency vehicles. */
const STREETS: Record<string, number[]> = {
  us: [270, 370, 100, 170, 35, 14], ca: [260, 370, 140, 150, 25, 14], au: [240, 330, 210, 130, 30, 14],
  mx: [340, 240, 260, 80, 15, 20], br: [300, 220, 370, 50, 5, 20], cn: [440, 330, 150, 8, 7, 20],
  in: [280, 220, 420, 8, 12, 20], jp: [300, 210, 410, 0, 0, 15], "": [270, 260, 380, 6, 9, 20],
};

/** The one map between two cities is the Bay Bridge. */
STREETS.connector = STREETS.us;

/** Leave the draws that put cars and rain on the map alone. */
export function seedOf(index: number, route: number, at: number) {
  let h = Math.imul(index + 1, 73856093) ^ Math.imul(route, 19349663) ^ Math.imul(Math.round(at * 1000), 83492791);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function kindOf(country: string, seed: number, bus: boolean) {
  const mix = STREETS[country] ?? STREETS[""], count = bus ? mix.length : mix.length - 1;
  let sum = 0;
  for (let i = 0; i < count; i++) sum += mix[i];
  let pick = seed * sum, k = 0;
  while (k < count - 1 && (pick -= mix[k]) >= 0) k++;
  return k;
}
