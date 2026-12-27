import * as THREE from "three";
import { bayOf, facadeOf, rollOf } from "../facades.ts";
import { holds, type Solid } from "../pick.ts";
import { FACADE, type Look } from "../shaders.ts";
import type { World } from "./collide.ts";
import type { Roads } from "./roads.ts";

const FADE = 64, STEP = 10;
const vertex = /* glsl */ `
  varying vec3 vOut, vPaint, vPosition;
  void main() {
    vOut = normalize(mat3(instanceMatrix) * normal);
    vPaint = instanceColor;
    vPosition = (instanceMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vPosition, 1.0);
  }`;
const fragment = /* glsl */ `
  uniform vec3 uSun, uBeam, uShade;
  uniform float uStorm, uSnow;
  varying vec3 vOut, vPaint, vPosition;
  void main() {
    float fade = smoothstep(38.0, ${FADE.toFixed(1)}, distance(cameraPosition, vPosition));
    if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < fade) discard;
    vec3 paint = mix(vPaint, vec3(1.14, 1.13, 1.12), uSnow * max(vOut.y, 0.0) * 0.92);
    vec3 light = uShade * (0.6 + 0.12 * vOut.y) + uBeam * 0.62 * max(dot(vOut, uSun), 0.0) * (1.0 - uStorm * 0.75);
    gl_FragColor = vec4(paint * light, 1.0);
  }`;

/** A low vent needs a clear patch of roof. A bounding box alone can put it over a courtyard. */
function fits(ring: THREE.Vector2[], x: number, z: number) {
  if (!holds(ring, x, -z)) return false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], dx = b.x - a.x, dz = a.y - b.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z + a.y) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - a.x - t * dx, z + a.y - t * dz) < 1.2) return false;
  }
  return true;
}

/** One reusable batch for the street. These shallow details never enter the picking or collision meshes. */
export function trimOf(scene: THREE.Scene, world: World, roads: Roads, look: Look, uniforms: Record<string, THREE.IUniform>, small: boolean) {
  const limit = small ? 192 : 384, material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, limit), seat = new THREE.Object3D();
  const stone = new THREE.Color(0.73, 0.7, 0.64), metal = new THREE.Color(0.43, 0.45, 0.46);
  mesh.setColorAt(0, stone);
  mesh.count = 0;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const draw = ({ ring, low, high, flat }: Solid) => {
    if (!flat) return;
    const [index, , height] = flat, tall = high - low, area = THREE.ShapeUtils.area(ring), turn = Math.sign(area);
    if (tall < 8 || tall > 38 || Math.abs(area) < 45 || facadeOf(height / 2, rollOf(index, 1), look.glass) !== FACADE.punched) return;
    const bay = bayOf(FACADE.punched, 0, height / 2, (index * 7.31) % 97, look.front);
    let front = -1, nearest = 12, bays = 0, middle = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], length = a.distanceTo(b);
      if (length <= bay * 1.5) { bays += length / bay; continue; }
      // Match the whole window bays in buildingGeometry and the two-bay panes in the wall shader.
      const start = Math.ceil(bays), count = Math.round(length / bay);
      bays = start + count;
      if (length < 7 || length > 38) continue;
      const nx = (b.y - a.y) / length * turn, nz = (b.x - a.x) / length * turn;
      const distance = roads.edge((a.x + b.x) / 2 + nx * 2, -(a.y + b.y) / 2 + nz * 2);
      if (distance < nearest) {
        front = i; nearest = distance;
        middle = (Math.floor((start + count / 2) / 2) * 2 + 1 - start) / count;
      }
    }
    if (front < 0) return;
    const a = ring[front], b = ring[(front + 1) % ring.length], length = a.distanceTo(b);
    const nx = (b.y - a.y) / length * turn, nz = (b.x - a.x) / length * turn, x = (a.x + b.x) / 2, z = -(a.y + b.y) / 2;
    seat.rotation.y = Math.atan2(nx, nz);
    const box = (along: number, y: number, off: number, w: number, h: number, d: number, color = stone) => {
      seat.position.set(x + nz * along + nx * off, y, z - nx * along + nz * off);
      seat.scale.set(w, h, d);
      seat.updateMatrix();
      mesh.setMatrixAt(mesh.count, seat.matrix);
      mesh.setColorAt(mesh.count++, color);
    };
    box(0, high - 0.18, 0.12, length, 0.24, 0.3);
    box(0, high - 0.39, 0.06, length, 0.18, 0.17);
    // Leave glazing open and stay below the signs, whose lower edge is 3.705 m above the street.
    const along = (middle - 0.5) * length * turn, ground = world.ground(x + nz * along + nx, z - nx * along + nz);
    if (tall > 12 && Math.abs(ground - low) < 0.5 && Math.abs(along) + 1.2 < length / 2) {
      for (const side of [-1, 1]) box(along + side, ground + 1.45, 0.06, 0.16, 3, 0.18);
      box(along, ground + 3.06, 0.11, 2.32, 0.22, 0.28);
    }
    // Larger roofs already have plant. The flat deck is one meter below the parapet.
    if (Math.abs(area) < 260 && fits(ring, x - nx * 2.5, z - nz * 2.5)) {
      box(0, high - 0.72, -2.5, 1.2, 0.56, 0.8, metal);
      box(0, high - 0.39, -2.5, 1.38, 0.1, 0.98);
    }
  };
  let px = Infinity, pz = Infinity, previous: Solid[] | undefined;
  return {
    follow(x: number, z: number, contact: Solid[]) {
      if (previous === contact && Math.hypot(x - px, z - pz) < STEP) return;
      px = x; pz = z; previous = contact;
      mesh.count = 0;
      const distance = ({ box: { min, max } }: Solid) => Math.hypot(Math.max(min.x - x, x - max.x, 0), Math.max(min.z - z, z - max.z, 0));
      const nearby = world.near(x, z, FADE + STEP).filter((s) => s.flat && s.ring.length <= 24 && distance(s) <= FADE + STEP);
      nearby.sort((a, b) => distance(a) - distance(b));
      for (const s of nearby.slice(0, small ? 64 : 128)) {
        if (mesh.count + 7 > limit) break;
        draw(s);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() { scene.remove(mesh); mesh.dispose(); mesh.geometry.dispose(); material.dispose(); },
  };
}
