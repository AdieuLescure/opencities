import * as THREE from "three";

type Program = { isReady(): boolean; getUniforms(): unknown };
type Drawn = THREE.Object3D & { material?: THREE.Material | THREE.Material[] };
type Painter = Pick<THREE.WebGLRenderer, "compile"> & { properties: { get(m: THREE.Material): unknown } };

/** Programs whose first questions were already asked, for every renderer on the page. */
const asked = new WeakSet<Program>();
/** Whether a program is done and answered its first questions. The first ones about a program are slow, so `may` says whether there is still time for them. */
export function answered(program: Program, may: () => boolean) {
  if (asked.has(program)) return true;
  if (!program.isReady() || !may()) return false;
  asked.add(program);
  program.getUniforms();
  return true;
}

const drawn = (o: Drawn) => !!o.material && ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite);
/** What three.js looks at besides the material itself when it picks a program. Things alike in this share one, so a street of houses asks once. */
const kindOf = (o: Drawn) => {
  const m = o as THREE.InstancedMesh & THREE.SkinnedMesh, g = m.geometry as THREE.BufferGeometry | undefined;
  return (m.isInstancedMesh ? 1 : 0) + (m.isInstancedMesh && m.instanceColor ? 2 : 0) + (m.isSkinnedMesh ? 4 : 0) + (g?.attributes.tangent ? 8 : 0) + (g?.attributes.color ? 16 : 0) + (g?.morphAttributes.position ? 32 : 0) + ((o as THREE.Points).isPoints ? 64 : 0);
};

/**
 * The same things, but of those that share a program only the first. three.js makes a program apiece for shapes with and without normals, and then uses just one of them.
 * It also counts the lights of `what` on top of those of `scene`. What is already in there would count twice, and every program would be made for a light too many.
 */
export function once(what: THREE.Object3D, scene: THREE.Object3D | null = null) {
  let top = what;
  while (top !== scene && top.parent) top = top.parent;
  const some = new THREE.Object3D(), seen = new Map<unknown, Set<number>>();
  some.traverse = (each) => what.traverse((o) => {
    // Without its shape three.js makes a program that nothing uses later. `gateOf` asks once the shape is there.
    if (!drawn(o) || !Object.keys(((o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined)?.attributes ?? { none: 0 }).length) return;
    const kind = kindOf(o), material = (o as Drawn).material, own = seen.get(material) ?? new Set<number>();
    if (!Array.isArray(material) && own.has(kind)) return;
    seen.set(material, own.add(kind));
    each(o);
  });
  some.traverseVisible = (each) => { if (top !== scene) what.traverseVisible(each); };
  return some;
}

/**
 * Keeps whatever the graphics chip isn't ready for out of the picture, while the chip gets ready in the background.
 * On someone's first visit a chip needs up to four seconds for one program, and the whole game would stand still if a picture asked for it at once.
 */
export function gateOf(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  let programs = new WeakMap<THREE.Material, Map<number, Program>>(), known = new WeakMap<THREE.Object3D, THREE.Material | THREE.Material[]>();
  const waiting = new Set<Drawn>(), held: [THREE.Object3D, number][] = [];
  let fresh: Drawn[] = [];
  const painter = renderer as unknown as Painter, listOf = (o: Drawn) => (Array.isArray(o.material) ? o.material : [o.material!]);
  const has = (o: Drawn) => { const kind = kindOf(o); return listOf(o).every((m) => programs.get(m)?.has(kind)); };
  /** Gives three.js just these things to prepare, and notes the program that each got. */
  const bunch = new THREE.Object3D();
  bunch.traverse = (each) => {
    for (const o of fresh) {
      // An earlier one in this very bunch may have asked for the same.
      if (has(o)) continue;
      each(o);
      const kind = kindOf(o);
      for (const m of listOf(o)) {
        const program = (painter.properties.get(m) as { currentProgram?: Program }).currentProgram;
        if (!program) continue;
        let own = programs.get(m);
        if (!own) programs.set(m, (own = new Map()));
        own.set(kind, program);
      }
    }
  };
  bunch.traverseVisible = () => {};
  /** Has these prepared, and says whether all of them can be drawn without a wait. */
  const ask = (list: Drawn[], camera: THREE.Camera, may: () => boolean) => {
    fresh = list.filter((o) => !has(o));
    if (fresh.length) painter.compile(bunch, camera, scene);
    fresh = [];
    let all = true;
    for (const o of list) if (!done(o, may)) all = false;
    return all;
  };
  const done = (o: Drawn, may: () => boolean) => { const kind = kindOf(o); return listOf(o).every((m) => { const p = programs.get(m)?.get(kind); return !p || answered(p, may); }); };
  const clock = (ms: number) => { const until = performance.now() + ms; return () => performance.now() < until; };
  return {
    /** How many things are still kept out of the picture. */
    get waiting() { return waiting.size; },
    /** Whether all of these can be drawn right now. If not, the chip starts on them. */
    ready: (list: THREE.Object3D[], camera: THREE.Camera) => ask((list as Drawn[]).filter(drawn), camera, clock(4)),
    /** Takes what isn't ready out of the next picture of `camera`. `release` puts it all back. Nothing that was ever drawn is taken out. */
    hold(camera: THREE.Camera) {
      const found: Drawn[] = [];
      scene.traverseVisible((o) => { if (drawn(o) && known.get(o) !== (o as Drawn).material && o.layers.test(camera.layers)) found.push(o); });
      waiting.clear();
      if (!found.length) return;
      const may = clock(4);
      ask(found, camera, () => false);
      for (const o of found) {
        if (known.has(o) || done(o, may)) { known.set(o, o.material!); continue; }
        waiting.add(o);
        // A layer is each thing's own business, where hiding it would also hide its children.
        held.push([o, o.layers.mask]);
        o.layers.mask = 0;
      }
    },
    release() { for (const [o, mask] of held.splice(0)) o.layers.mask = mask; },
    /** The chip lost everything it had, so everything has to be asked for again. */
    reset() { programs = new WeakMap(); known = new WeakMap(); waiting.clear(); },
  };
}
export type Gate = ReturnType<typeof gateOf>;
