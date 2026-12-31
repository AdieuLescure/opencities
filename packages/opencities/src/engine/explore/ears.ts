import type * as THREE from "three";
import type { buildCity } from "../build.ts";
import type { Solid } from "../pick.ts";
import { type Around, shoreAway, sizeOf, type Under } from "./hearing.ts";
import type { Passing, Sounds } from "./sounds.ts";
import { UNDER } from "./wheels.ts";

type City = Pick<Awaited<ReturnType<typeof buildCity>>, "under" | "cars" | "trafficState" | "rails" | "grove" | "air" | "paving">;
/** From how far away buildings and trees count, in meters. */
const NEAR = 80;
/** Square meters of water from which it counts as a river that is heard. */
const RIVER = 5e5;

/** What someone does right now. */
export type Listener = { at: THREE.Vector3; yaw: number; swift: number; high: number; car: { speed: number; gas: number; slide: number } | null; jet: number; /** On their feet, without planned steps. */ hurried: boolean };

/** How built up the 80 m around a spot are, from 0 for open country to 1 for the middle of a town. */
export function townAt(near: Parameters<typeof earsOf>[1], x: number, z: number) {
  // A building can have many parts, and only what stands within reach counts.
  const seen = new Map<string, number>();
  let walls = 0;
  for (const s of near(x, z, NEAR)) {
    const { min, max } = s.box, wide = Math.min(max.x, x + NEAR) - Math.max(min.x, x - NEAR), deep = Math.min(max.z, z + NEAR) - Math.max(min.z, z - NEAR);
    if (!s.site && wide > 0 && deep > 0) seen.set(s.id, Math.max(seen.get(s.id) ?? 0, wide * deep * 0.75));
  }
  for (const v of seen.values()) walls += v;
  return Math.min(1, walls / (4 * NEAR * NEAR * 0.5));
}

/** Listens for whoever walks: it looks around for what makes a sound, and hands it to `sounds.ts`, which loads when they first want to hear anything. */
export function earsOf(city: City, near: (x: number, z: number, r: number) => Solid[], water: number[][], useOf: (id: string) => string | undefined) {
  let made: Sounds | null = null, loading: Promise<void> | null = null, on = false, gone = false, since = 1, looked = 1, far = 0;
  const around: Around = { town: 0, trees: 0, river: Infinity, pond: Infinity, night: 0, sun: 1, rain: 0, snow: 0, high: 0, speed: 0 };
  // The scene's meters: the map counts half meters, with north up.
  const rings = water.map((r) => r.map((v, i) => (i % 2 ? -v : v) / 2)), rivers = rings.filter((r) => sizeOf(r) > RIVER), ponds = rings.filter((r) => sizeOf(r) <= RIVER);
  const passing: Passing[] = [], were = new Map<string, { x: number; z: number }>(), here = { x: 0, z: 0 };
  const underOf = (x: number, z: number): Under => { const g = city.under(x, z); return g === UNDER.road ? "asphalt" : g === UNDER.paved ? "stone" : g === UNDER.gravel ? "gravel" : "grass"; };
  const look = (x: number, z: number) => {
    let trees = 0;
    for (const cell of city.grove.cells) {
      if (Math.abs(cell.middle.x - x) > 400 + NEAR || Math.abs(cell.middle.z - z) > 400 + NEAR) continue;
      for (const mesh of cell.near) { const t = mesh.geometry.attributes.aTree; for (let i = 0; i < t.count; i++) if ((t.getX(i) - x) ** 2 + (t.getY(i) - z) ** 2 < NEAR * NEAR) trees++; }
    }
    around.town = townAt(near, x, z); around.trees = Math.min(1, trees / 60);
    around.river = shoreAway(rivers, x, z); around.pond = shoreAway(ponds, x, z);
  };
  const quiet = () => { if (made && on) void made.set(!document.hidden); };
  document.addEventListener("visibilitychange", quiet);
  return {
    get on() { return on; },
    /** What the sounds make of this spot, to look at while testing. */
    get around() { return around; },
    /** Turns the sounds on or off. Browsers want a key or a click first, so call it from one. */
    async hear(next: boolean) {
      on = next;
      if (next && !made) { loading ??= import("./sounds.ts").then(({ soundsOf }) => { if (!gone) made = soundsOf(); }).catch((e) => { loading = null; console.warn(e); }); await loading; }
      if (!gone) await made?.set(on && !document.hidden);
    },
    step(who: Listener, speed: number) { if (made && on) made.foot(underOf(who.at.x, who.at.z), Math.min(1, speed / 6)); },
    land(hard: number) { if (made && on) made.land(Math.min(1, hard / 9)); },
    follow(who: Listener, dt: number) {
      if (!made || !on || !dt) return;
      const { x, z } = who.at;
      if ((looked += dt) > 0.7 && (looked > 6 || Math.hypot(x - here.x, z - here.z) > 8)) { looked = 0; here.x = x; here.z = z; look(x, z); }
      Object.assign(around, city.air(), { high: who.high, speed: who.swift });
      if ((since += dt) > 0.1) {
        passing.length = 0;
        city.cars.forEach((c, i) => { if (city.trafficState[i] && Math.abs(c.x - x) < 110 && Math.abs(c.z - z) < 110) passing.push({ id: i, x: c.x, z: c.z, speed: city.trafficState[i].now }); });
        const count = new Map<string, number>();
        for (const t of city.rails()?.trains ?? []) {
          const n = count.get(t.name) ?? 0, id = `${t.name} ${n}`, w = were.get(id), moved = w ? Math.hypot(t.x - w.x, t.z - w.z) / since : 0;
          count.set(t.name, n + 1); were.set(id, { x: t.x, z: t.z });
          // A train that starts its way again hasn't flown there.
          if (moved < 100) passing.push({ id, x: t.x, z: t.z, speed: moved, train: true });
        }
        since = 0;
      }
      // Someone who gets around quickly has no planned steps, so their feet are counted by the way.
      if (who.hurried && who.swift > 1) { far += Math.min(who.swift, 9) * dt; if (far > 1.9) { far = 0; made.foot(underOf(x, z), 0.7); } } else far = 0;
      made.follow({
        x, z, yaw: who.yaw, around, passing, engine: who.car, jet: who.jet, under: underOf(x, z),
        bells: () => near(x, z, 1600).filter((s) => useOf(s.id) === "church").map((s) => ({ x: (s.box.min.x + s.box.max.x) / 2, z: (s.box.min.z + s.box.max.z) / 2 })),
      }, dt);
    },
    dispose() { gone = true; on = false; document.removeEventListener("visibilitychange", quiet); made?.dispose(); made = null; },
  };
}
