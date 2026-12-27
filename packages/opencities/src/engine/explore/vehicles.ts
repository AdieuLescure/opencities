// Vehicles by Open Robotics (CC BY 3.0), prepared by Danno Mayer's Jetpack City (MIT). See DATA-LICENSE.md.
import * as THREE from "three";
import { KINDS, type Kind } from "../fleet-kinds.ts";
import type { VehicleSpot } from "../lanes.ts";
import type { buildLight } from "../light.ts";
import { fog } from "../shaders.ts";

type Light = ReturnType<typeof buildLight>["uniforms"];
type Piece = [start: number, count: number];
type Shape = { pos: Piece; nor: Piece; uv: Piece; part: Piece; hub: Piece; index: Piece };
type Body = { id: Kind["body"]; long: number; lods: Shape[] };

const paints = ["#efefeb", "#f7f7f4", "#e2e4e6", "#28292d", "#323439", "#595b60", "#74787e", "#989ca1", "#b9bcc1", "#ced0cf", "#364e70", "#96332e", "#35584a"].map((c) => new THREE.Color(c));
/** Bounds of the head lamps on each sheet, to keep the grille from lighting up. */
const lenses: Record<Kind["body"], THREE.Vector4> = {
  saloon: new THREE.Vector4(274, 818, 367, 932), hatchback: new THREE.Vector4(264, 852, 401, 982),
  pickup: new THREE.Vector4(927, 733, 1003, 825), offroad: new THREE.Vector4(870, 482, 951, 565),
  bus: new THREE.Vector4(551, 562, 617, 584),
};
/** The far shapes lose the lenses. Keep their centers, front then back. */
const lamps: Record<Kind["body"], THREE.Vector4> = {
  saloon: new THREE.Vector4(0.64, 0.75, 0.79, 0.96), hatchback: new THREE.Vector4(0.67, 0.76, 0.71, 1.09),
  pickup: new THREE.Vector4(0.81, 0.95, 0.92, 1.05), offroad: new THREE.Vector4(0.69, 1.16, 0.9, 1.21),
  bus: new THREE.Vector4(0.94, 1, 1.07, 1.38),
};

/** The same seed also picks the kind, so use a different part of it. */
export function paintOf(kind: number, seed: number) {
  const pick = (seed * 613) % 1;
  return paints[KINDS[kind].body === "bus" && pick < 0.75 ? 0 : Math.floor(pick * paints.length)];
}

/** Give each change a little room before changing back. Level 3 is the plain car. */
export function levelOf(distance: number, last: number, small: boolean) {
  if (distance < (small ? 8 : 22) + (last === 0 ? 1 : 0)) return 0;
  if (distance < (last <= 1 ? 84 : 80)) return 1;
  return distance < (small ? 180 : 260) + (last <= 2 ? 6 : 0) ? 2 : 3;
}

const vertex = /* glsl */ `
  attribute float part; attribute vec2 hub; attribute vec3 drive;
  uniform vec3 uSize;
  varying vec3 vColor, vOut, vRay, vAt; varying vec2 vPic; varying float vPart, vBrake, vDist;
  void main() {
    vec3 p = position / 4000.0, n = normal;
    if (part == 2.0 || part == 3.0) {
      vec2 center = hub / 4000.0;
      mat2 turn = mat2(drive.x, drive.y, -drive.y, drive.x);
      p.yz = center + turn * (p.yz - center);
      n.yz = turn * n.yz;
    }
    vAt = p; vPart = part; vPic = uv; vColor = instanceColor; vBrake = drive.z;
    vOut = normalize(mat3(instanceMatrix) * (n / uSize));
    vec4 world = modelMatrix * instanceMatrix * vec4(p * uSize, 1.0);
    vRay = world.xyz - cameraPosition;
    vec4 mv = viewMatrix * world;
    vDist = -mv.z; gl_Position = projectionMatrix * mv;
  }`;

const fragment = /* glsl */ `
  ${fog}
  uniform vec3 uSky, uMid; uniform sampler2D uPic; uniform float uHalf, uStorm; uniform vec4 uLens, uLamps;
  varying vec3 vColor, vOut, vRay, vAt; varying vec2 vPic; varying float vPart, vBrake, vDist;
  void main() {
    vec3 n = normalize(vOut);
    vec3 light = uShade * (0.68 + 0.12 * n.y) + uBeam * (0.45 * max(dot(n, uSun), 0.0) * (1.0 - uStorm * 0.75));
    vec4 t = texture2D(uPic, vPic);
    vec3 c;
    if (vPart < 1.5) {
      // Alpha names the surface. Even the darkest glass is solid.
      float paint = smoothstep(0.53, 0.78, t.a);
      float pane = vPart > 0.5 ? 1.0 : 1.0 - smoothstep(0.12, 0.41, t.a);
      c = mix(t.rgb * mix(vec3(1.0), vColor, paint), vec3(0.016, 0.024, 0.036), pane) * light;
      float away = length(vRay);
      vec3 ray = vRay / max(away, 0.001), r = reflect(ray, n);
      // The same gray as the sky itself in rain.
      vec3 sky = mix(uHorizon, mix(uMid, uHorizon * 0.88, uStorm), smoothstep(0.0, 0.34, r.y));
      sky = mix(sky, mix(uSky, uHorizon * 0.68, uStorm), smoothstep(0.34, 0.94, r.y));
      vec3 street = vec3(0.20, 0.19, 0.18) * uGround;
      vec3 reflection = mix(street, sky, smoothstep(-0.12, 0.16, r.y));
      float edge = pow(1.0 - clamp(-dot(ray, n), 0.0, 1.0), 4.0);
      float gloss = paint * (0.055 + 0.32 * edge) + pane * (0.14 + 0.62 * edge);
      c = mix(c, reflection, gloss) + uBeam * (paint + pane) * 0.55 * pow(max(dot(r, uSun), 0.0), 250.0) * (1.0 - uStorm);
      // Only the fixed red and clear lenses near the bumpers, never the paint.
      if (abs(vAt.z) > uHalf - 0.85 && abs(vAt.x) > 0.44 && vAt.y > 0.48 && vAt.y < 1.65) {
        float lens = (1.0 - paint) * (1.0 - pane);
        vec2 offset = (vec2(abs(vAt.x), vAt.y) - (vAt.z > 0.0 ? uLamps.xy : uLamps.zw)) / vec2(0.20, 0.13);
        float spot = 1.0 - smoothstep(0.18, 1.0, dot(offset, offset)), far = smoothstep(42.0, 78.0, away);
        if (vAt.z < 0.0) {
          float red = smoothstep(0.055, 0.25, t.r - 2.0 * max(t.g, t.b));
          c += vec3(1.0, 0.036, 0.012) * mix(red * lens, spot, far) * (0.05 + 0.43 * uNight + 0.85 * vBrake);
        } else {
          vec2 p = vPic * vec2(1280.0, 1024.0);
          float white = all(greaterThan(p, uLens.xy)) && all(lessThan(p, uLens.zw)) ? smoothstep(0.07, 0.42, min(t.r, min(t.g, t.b))) : 0.0;
          c += vec3(1.0, 0.94, 0.80) * mix(white * lens, spot, far) * (0.08 + 1.3 * uNight);
        }
      }
    } else if (vPart < 2.5) c = vec3(0.022) * light;
    else if (vPart < 3.5) c = t.rgb * light * 1.12;
    else if (vPart < 4.5) c = vec3(0.80, 0.81, 0.77) * light;
    else c = vec3(0.012) * light;
    gl_FragColor = vec4(haze(c, vDist), 1.0);
  }`;

function shadowOf(light: Light, far: THREE.IUniform<number>, count: number) {
  const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...light, uFar: far }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -20,
    vertexShader: /* glsl */ `
      varying vec2 vAt; varying float vDist;
      void main() {
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vAt = position.xz; vDist = -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      ${fog}
      varying vec2 vAt; varying float vDist;
      void main() {
        vec2 edge = smoothstep(vec2(0.45, 0.64), vec2(1.0), abs(vAt));
        float dark = (1.0 - edge.x) * (1.0 - edge.y) * (0.56 - 0.34 * uNight);
        dark *= 1.0 - smoothstep(uFar * 0.32, uFar * 1.25, vDist);
        gl_FragColor = vec4(0.0, 0.0, 0.0, dark * (1.0 - smoothstep(76.0, 90.0, vDist)));
      }`,
  });
  return batch(plane, material, count, 6);
}

function batch(g: THREE.BufferGeometry, material: THREE.ShaderMaterial, count: number, order: number) {
  const m = new THREE.InstancedMesh(g, material, count);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.count = 0; m.visible = m.frustumCulled = false; m.renderOrder = order;
  m.boundingSphere = new THREE.Sphere();
  return m;
}

async function fetchFile(url: string) {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`);
  return r;
}

/** The arrays are ready for the graphics chip, still in the units of the file. */
async function shapesOf(url: string, small: boolean) {
  const r = await fetchFile(`${url}.bin`);
  const file = await new Response(r.body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const at = 4 + new DataView(file).getUint32(0, true);
  const { cars }: { cars: Body[] } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, at - 4)));
  const wanted = new Set(KINDS.map((kind) => kind.body));
  if (cars.length !== wanted.size || cars.some((c) => !wanted.delete(c.id) || c.lods.length !== 3)) throw new Error(`Bad traffic models: ${url}.bin`);
  function view<T extends THREE.TypedArray>(Type: new (b: ArrayBuffer, at: number, n: number) => T, [start, n]: Piece) {
    return new Type(file, at + start, n);
  }
  function geometry(l: Shape) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(view(Int16Array, l.pos), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(view(Int8Array, l.nor), 3, true));
    g.setAttribute("uv", new THREE.BufferAttribute(view(Uint16Array, l.uv), 2, true));
    g.setAttribute("part", new THREE.BufferAttribute(view(Uint8Array, l.part), 1));
    g.setAttribute("hub", new THREE.BufferAttribute(view(Int16Array, l.hub), 2));
    return g.setIndex(new THREE.BufferAttribute(view(Uint16Array, l.index), 1));
  }
  const pictures = await Promise.all(cars.map(async ({ id }) => (await fetchFile(`${url}-${id}.webp`)).blob()));
  const models = new Map<Kind["body"], { half: number; sheet: THREE.Texture<ImageBitmap>; shapes: THREE.BufferGeometry[] }>();
  function dispose() {
    for (const { sheet, shapes } of models.values()) {
      if (sheet.onUpdate) sheet.image.close();
      sheet.dispose();
      for (const g of shapes) g.dispose();
    }
  }
  try {
    for (const [i, body] of cars.entries()) {
      const shapes = body.lods.map(geometry);
      const bitmap = await createImageBitmap(pictures[i], { premultiplyAlpha: "none", colorSpaceConversion: "none", ...(small && { resizeWidth: 640, resizeHeight: 512 }) });
      const sheet = new THREE.Texture(bitmap);
      sheet.flipY = false; sheet.colorSpace = THREE.SRGBColorSpace; sheet.needsUpdate = true;
      sheet.onUpdate = () => { bitmap.close(); sheet.onUpdate = null; };
      models.set(body.id, { half: body.long / 2, sheet, shapes });
    }
  } catch (error) { dispose(); throw error; }
  return { models, dispose };
}

/** Neighboring maps draw with the same renderer. Count them even while the file is coming. */
const shared = new Map<string, { users: number; file: ReturnType<typeof shapesOf> }>();
async function borrow(url: string, small: boolean) {
  const key = `${small}:${url}`;
  const entry = shared.get(key) ?? { users: 0, file: shapesOf(url, small).catch((error) => { shared.delete(key); throw error; }) };
  shared.set(key, entry);
  entry.users++;
  const file = await entry.file;
  return {
    models: file.models,
    release() { if (--entry.users === 0) { shared.delete(key); file.dispose(); } },
  };
}

const FINE = 8;

/** Trade the plain cars for models only while someone roams. */
export async function vehiclesOf(scene: THREE.Scene, traffic: THREE.InstancedMesh, cars: readonly VehicleSpot[], light: Light, far: THREE.IUniform<number>, storm: THREE.IUniform<number>, small: boolean, url: string) {
  const count = cars.length;
  if (!count) return { show() {}, dispose() {} };
  const file = await borrow(url, small);
  const capacity = new Uint32Array(KINDS.length);
  for (const car of cars) capacity[car.kind]++;
  const meshes: ReturnType<typeof batch>[] = [], materials: THREE.ShaderMaterial[] = [];
  const bases: THREE.BufferGeometry[] = [], own: THREE.BufferGeometry[] = [];
  const plain = traffic.instanceMatrix, visible = new Uint32Array(count), heights = new Float32Array(count);
  let shown = 0, closed = false;
  function dispose() {
    if (closed) return;
    closed = true;
    for (let j = 0; j < shown; j++) {
      const i = visible[j], y = 16 * i + 13;
      if (plain.array[y] === -10000) plain.array[y] = heights[i];
    }
    if (shown) plain.needsUpdate = true;
    shown = 0;
    for (const m of meshes) { m.removeFromParent(); m.dispose(); }
    for (const g of own) {
      // Three frees every attached buffer on dispose. Only drive belongs to this map.
      if (g.attributes.drive) {
        g.setIndex(null);
        for (const name in g.attributes) if (name !== "drive") g.deleteAttribute(name);
      }
      g.dispose();
    }
    for (const m of materials) m.dispose();
    file.release();
  }

  let ready = 0;
  try {
    for (const [kind, { body, across, along }] of KINDS.entries()) {
      const { half, sheet, shapes } = file.models.get(body)!;
      const uniforms = { ...light, uFar: far, uStorm: storm, uPic: { value: sheet }, uLens: { value: lenses[body] }, uLamps: { value: lamps[body] }, uHalf: { value: half }, uSize: { value: new THREE.Vector3(across, along, along) } };
      const material = new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment });
      materials.push(material);
      for (let level = 0; level < 3; level++) {
        const base = shapes[level], g = new THREE.BufferGeometry().setIndex(base.index);
        Object.assign(g.attributes, base.attributes);
        const n = Math.max(1, level ? capacity[kind] : Math.min(capacity[kind], FINE)), m = batch(g, material, n, 10);
        const attribute = () => new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
        m.instanceColor = attribute(); m.geometry.setAttribute("drive", attribute());
        meshes.push(m); bases.push(base); own.push(g);
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } catch (error) { dispose(); throw error; }
  const shadow = shadowOf(light, far, count);
  meshes.push(shadow); own.push(shadow.geometry); materials.push(shadow.material);
  for (const [i, m] of meshes.entries()) m.onAfterRender = () => { ready++; m.geometry = own[i]; m.onAfterRender = THREE.Object3D.prototype.onAfterRender; };
  scene.add(...meshes);

  const levels = new Uint8Array(count).fill(3), nearest = new Uint32Array(FINE), distance = new Float64Array(count);
  const frustum = new THREE.Frustum(), sphere = new THREE.Sphere(), matrix = new THREE.Matrix4(), size = new THREE.Vector3();
  function show(camera: THREE.Camera, around?: number) {
    // Warm the bases themselves, so Three can free their buffers even if the last map never drew.
    if (ready < meshes.length) {
      // One kind per frame, alongside the last kind's own drive buffers. All still have count zero.
      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i];
        m.visible = i >= ready - 3 && i < ready + 3;
        if (m.visible && i >= ready && m !== shadow) m.geometry = bases[i];
      }
      return;
    }
    for (let i = 0; i < meshes.length; i++) meshes[i].count = 0;
    if (around === undefined) frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = camera.position, end = small ? 186 : 266;
    let fine = 0;
    shown = 0;
    for (let i = 0; i < traffic.count; i++) {
      const y = 16 * i + 13;
      if (plain.array[y] < -5000) continue;
      const car = cars[i], dx = car.x - eye.x, dy = car.y - eye.y, dz = car.z - eye.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= end * end) { levels[i] = 3; continue; }
      if (around === undefined) {
        sphere.center.set(car.x, car.y + car.tall / 2, car.z); sphere.radius = car.long + 1;
        if (!frustum.intersectsSphere(sphere)) continue;
      }
      const d = Math.sqrt(d2), last = levels[i], level = levelOf(d, last, small);
      levels[i] = level;
      if (level === 3) continue;
      visible[shown++] = i; heights[i] = plain.array[y]; plain.array[y] = -10000;
      distance[i] = d;
      if (level !== 0) continue;
      // Keep the nearest eight. A car already in the set gets a meter's head start.
      distance[i] -= last === 0 ? 1 : 0;
      let j = fine;
      while (j && distance[nearest[j - 1]] > distance[i]) j--;
      if (j === FINE) { levels[i] = 1; continue; }
      if (fine === FINE) levels[nearest[FINE - 1]] = 1;
      else fine++;
      for (let k = fine - 1; k > j; k--) nearest[k] = nearest[k - 1];
      nearest[j] = i;
    }
    if (shown) plain.needsUpdate = true;
    for (let j = 0; j < shown; j++) {
      const i = visible[j], car = cars[i], { x, y, z, cos, sin, kind } = car;
      const c = Math.cos(car.pitch), s = Math.sin(car.pitch), spin = car.rolled / KINDS[kind].wheel;
      matrix.set(cos, -sin * s, sin * c, x, 0, c, s, y, -sin, -cos * s, cos * c, z, 0, 0, 0, 1);
      const m = meshes[kind * 3 + levels[i]], slot = m.count++;
      m.setMatrixAt(slot, matrix); m.setColorAt(slot, paintOf(kind, car.seed));
      m.geometry.attributes.drive.setXYZ(slot, Math.cos(spin), Math.sin(spin), car.brake);
      if (distance[i] < 90) {
        matrix.scale(size.set(car.wide * 1.38, 1, car.long * 1.16)).setPosition(x, y + 0.045, z);
        shadow.setMatrixAt(shadow.count++, matrix);
      }
    }
    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i];
      m.visible = m.count > 0;
      if (!m.visible) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) { m.instanceColor.needsUpdate = true; m.geometry.attributes.drive.needsUpdate = true; }
    }
  }
  return { show, dispose };
}
