/** Finer ground in some squares of the height grid, such as a steep riverbank. Each square is cut into `across` by `across` smaller ones. `squares` says which, counted row by row from the northwest, and `steps` holds the heights of each one's own corners but the last row and column, in decimeters. Both are written as the change from the number before. */
export type Fine = { across: number; squares: number[]; steps: number[] | string; /** How many steps make a meter, 10 unless it says otherwise. A paved street needs more, or it bumps. */ unit?: number };
type Grid = { across: number; fine?: Fine };

/** Small whole numbers as text: each takes one byte, or two or three when it is large, and the bytes are written as base64. A third of the size of a list, and read at once. */
export function packSteps(steps: ArrayLike<number>) {
  const bytes: number[] = [];
  for (let i = 0; i < steps.length; i++) { let v = steps[i] < 0 ? -2 * steps[i] - 1 : 2 * steps[i]; while (v > 127) { bytes.push((v & 127) | 128); v = Math.floor(v / 128); } bytes.push(v); }
  let text = "";
  for (let i = 0; i < bytes.length; i += 3072) text += btoa(String.fromCharCode(...bytes.slice(i, i + 3072)));
  return text;
}
export function unpackSteps(steps: number[] | string) {
  if (typeof steps !== "string") return steps;
  const raw = atob(steps), out = new Int32Array(raw.length);
  let n = 0, v = 0, by = 1;
  for (let i = 0; i < raw.length; i++) { const b = raw.charCodeAt(i); v += (b & 127) * by; if (b > 127) { by *= 128; continue; } out[n++] = v & 1 ? -(v + 1) / 2 : v / 2; v = 0; by = 1; }
  return out.subarray(0, n);
}

/** The heights inside each finer square, with its last row and column, by the square's place in the grid. A side shared with an ordinary square stays straight, so no gap opens between them. */
export function finerOf({ across, fine }: Grid, up: ArrayLike<number>): Map<number, Float32Array> {
  const out = new Map<number, Float32Array>();
  if (!fine) return out;
  const n = fine.across, w = n + 1, steps = unpackSteps(fine.steps);
  let square = 0, sum = 0, s = 0;
  for (const step of fine.squares) {
    square += step;
    const own = new Float32Array(w * w);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) own[j * w + i] = (sum += steps[s++]) / (fine.unit ?? 10);
    out.set(square, own);
  }
  // A corner between four finer squares is as exact as the rest of them. Any other one is shared with an ordinary square, and has its height.
  const corner = (k: number) => (k % across && out.has(k) && out.has(k - 1) && out.has(k - across) && out.has(k - across - 1) ? out.get(k)![0] : up[k]), exact = new Map([...out.keys()].map((k) => [k, [corner(k), corner(k + 1), corner(k + across), corner(k + across + 1)]]));
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  // First the far sides, from the neighbors' own near sides.
  for (const [k, own] of out) {
    const [a, b, c, d] = exact.get(k)!, east = k % across < across - 2 ? out.get(k + 1) : undefined, south = out.get(k + across);
    for (let i = 0; i < n; i++) {
      own[i * w + n] = east ? east[i * w] : mix(b, d, i / n);
      own[n * w + i] = south ? south[i] : mix(c, d, i / n);
      if (!(k % across && out.has(k - 1))) own[i * w] = mix(a, c, i / n);
      if (!out.has(k - across)) own[i] = mix(a, b, i / n);
    }
    [own[0], own[n], own[n * w], own[n * w + n]] = [a, b, c, d];
  }
  return out;
}
