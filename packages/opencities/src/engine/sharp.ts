import * as THREE from "three";

const METERS = 111320;

/** Sharp aerial photos around the camera, straight from a public photo service that lets any page ask for a box of the country. A place names it in its style, as `sharp`. */
export type Sharp = { /** Where to ask. `{box}` becomes south, west, north and east in degrees. */ url: string; /** Meters per pixel of each picture, finest first. */ scales: number[] };
const SIDE = 8, TILE = 512, FULL = SIDE * TILE, AT_ONCE = 6;

/** One picture that wraps around: a photo leaves its place when the one eight further on takes it, so moving never draws the rest again. */
function layer(scale: number) {
  const texture = new THREE.DataTexture(null, FULL, FULL), wide = TILE * scale, places = new Float32Array(SIDE * SIDE * 4).fill(1e6);
  Object.assign(texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
  // Nothing to send yet, only room to make.
  texture.source.dataReady = false;
  const map = new THREE.DataTexture(places, SIDE, SIDE, THREE.RGBAFormat, THREE.FloatType);
  map.needsUpdate = true;
  return { texture, map, places, wide, held: new Map<string, string>(), asked: new Map<string, AbortController>(), wanted: [] as [number, number][], ready: false };
}
const wrap = (n: number) => ((n % SIDE) + SIDE) % SIDE;

export function sharpPhotos({ url, scales }: Sharp, [lat0, lon0]: [number, number], half: number, wake: () => void) {
  const layers = scales.map(layer), kx = METERS * Math.cos((lat0 * Math.PI) / 180), missed = new Map<string, number>();
  let renderer: THREE.WebGLRenderer | null = null, closed = false, busy = 0, last = "";
  const uniforms: Record<string, THREE.IUniform> = { uSharp: { value: layers.map((l) => l.texture) }, uSharpMap: { value: layers.map((l) => l.map) }, uSharpWide: { value: layers.map((l) => l.wide) } };
  const next = () => {
    while (busy < AT_ONCE && renderer && !closed) {
      let job: { l: (typeof layers)[number]; i: number; j: number; key: string } | null = null;
      for (const l of layers) {
        const spot = l.wanted.find(([i, j]) => { const key = `${i},${j}`; return !l.asked.has(key) && l.held.get(`${wrap(i)},${wrap(j)}`) !== key && (missed.get(`${l.wide} ${key}`) ?? 0) < 3; });
        if (spot) { job = { l, i: spot[0], j: spot[1], key: spot.join() }; break; }
      }
      if (!job) return;
      busy++;
      void bring(job.l, job.i, job.j, job.key).finally(() => { busy--; next(); });
    }
  };
  const bring = async (l: (typeof layers)[number], i: number, j: number, key: string) => {
    const stop = new AbortController();
    l.asked.set(key, stop);
    try {
      const west = lon0 + (i * l.wide) / kx, east = lon0 + ((i + 1) * l.wide) / kx, north = lat0 - (j * l.wide) / METERS, south = lat0 - ((j + 1) * l.wide) / METERS;
      const r = await fetch(url.replace("{box}", [south, west, north, east].map((v) => v.toFixed(7)).join(",")), { signal: stop.signal });
      if (!r.ok) throw new Error(`Photos: ${r.status}`);
      const image = await createImageBitmap(await r.blob());
      if (closed || !renderer || image.width !== TILE || image.height !== TILE) return image.close();
      const piece = new THREE.Texture(image as unknown as HTMLImageElement);
      Object.assign(piece, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true });
      if (!l.ready) { l.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); l.texture.needsUpdate = true; renderer.initTexture(l.texture); l.ready = true; }
      const x = wrap(i), y = wrap(j);
      renderer.copyTextureToTexture(piece, l.texture, null, new THREE.Vector2(x * TILE, y * TILE));
      piece.dispose();
      image.close();
      l.held.set(`${x},${y}`, key);
      l.places.set([i, j, 1, 0], (y * SIDE + x) * 4);
      l.map.needsUpdate = true;
      wake();
    } catch (e) {
      // Without the service, the map's own photos stay.
      if (!stop.signal.aborted) { const k = `${l.wide} ${key}`; missed.set(k, (missed.get(k) ?? 0) + 1); if (missed.get(k) === 3) console.warn("A sharp photo didn't come", e); await new Promise((r) => setTimeout(r, 800)); }
    } finally { l.asked.delete(key); }
  };
  return {
    uniforms, count: layers.length,
    start(r: THREE.WebGLRenderer) { renderer = r; last = ""; next(); },
    /** Puts every photo back after the graphics chip lost them. */
    restore() { for (const l of layers) { l.held.clear(); l.places.fill(1e6); l.map.needsUpdate = true; l.ready = false; } last = ""; },
    status: () => layers.map((l) => ({ wanted: l.wanted.length, held: l.wanted.filter(([i, j]) => l.held.get(`${wrap(i)},${wrap(j)}`) === `${i},${j}`).length })),
    follow(eye: THREE.Vector3, target: THREE.Vector3, distance: number) {
      if (closed) return;
      // The middle lies between where someone stands and what they look at, nearer to them the lower they are.
      const far = Math.hypot(target.x - eye.x, target.z - eye.z), look = new THREE.Vector2(target.x - eye.x, target.z - eye.z);
      const key = `${Math.round(eye.x / 25)},${Math.round(eye.z / 25)},${Math.round(target.x / 25)},${Math.round(target.z / 25)}`;
      if (key === last) return;
      last = key;
      for (const l of layers) {
        const ahead = Math.min(far, l.wide * (far > 1 ? Math.max(1.5, 0) : 0)), at = distance > 200 ? target : { x: eye.x + (look.x / (far || 1)) * ahead, z: eye.z + (look.y / (far || 1)) * ahead }, ci = at.x / l.wide, cj = at.z / l.wide;
        // From higher up a pixel of the finer photos is smaller than one of the screen.
        const reach = distance > l.wide * 14 ? 0 : SIDE / 2, list: [number, number, number][] = [];
        for (let j = Math.ceil(cj - reach) - 1; j < cj + reach; j++) for (let i = Math.ceil(ci - reach) - 1; i < ci + reach; i++) {
          const x = (i + 0.5) * l.wide, z = (j + 0.5) * l.wide, off = Math.max(Math.abs(i + 0.5 - ci), Math.abs(j + 0.5 - cj));
          if (off <= SIDE / 2 - 0.5 && Math.abs(x) < half + l.wide / 2 && Math.abs(z) < half + l.wide / 2) list.push([i, j, Math.hypot(x - at.x, z - at.z)]);
        }
        l.wanted = list.sort((a, b) => a[2] - b[2]).map(([i, j]) => [i, j]);
        const keep = new Set(l.wanted.map((q) => q.join()));
        for (const [k, stop] of l.asked) if (!keep.has(k)) stop.abort();
      }
      next();
    },
    dispose() { closed = true; for (const l of layers) { for (const stop of l.asked.values()) stop.abort(); l.texture.dispose(); l.map.dispose(); } },
  };
}

/** Reads those photos. `at` is the scene's x and z in meters. The fourth number is 1 where one is there. */
export const sharpGlsl = /* glsl */ `
  #ifdef SHARP
  uniform sampler2D uSharp[SHARP]; uniform sampler2D uSharpMap[SHARP]; uniform float uSharpWide[SHARP];
  vec4 sharpIn(sampler2D picture, sampler2D map, float wide, vec2 at, vec2 dx, vec2 dy) {
    vec2 tile = floor(at / wide), cell = mod(tile, ${SIDE}.0); vec4 own = texelFetch(map, ivec2(cell), 0);
    if (abs(own.x - tile.x) > 0.5 || abs(own.y - tile.y) > 0.5) return vec4(0.0);
    float all = wide * ${SIDE}.0;
    return vec4(textureGrad(picture, at / all, dx / all, dy / all).rgb, 1.0);
  }
  vec4 sharpAt(vec2 at) {
    vec2 dx = dFdx(at), dy = dFdy(at);
    vec4 c = sharpIn(uSharp[0], uSharpMap[0], uSharpWide[0], at, dx, dy);
    #if SHARP > 1
    if (c.a < 0.5) c = sharpIn(uSharp[1], uSharpMap[1], uSharpWide[1], at, dx, dy);
    #endif
    return c;
  }
  #endif
`;
