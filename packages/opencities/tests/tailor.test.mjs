import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { PEOPLE } from "../src/engine/explore/folk.ts";
import { LOOKS } from "../src/engine/explore/looks.ts";
import { bodyWork, coarser, dressWork, WIDE, whole } from "../src/engine/explore/tailor.ts";

test("thirty different people: women, men and children, and some who do sport", () => {
  assert.ok(LOOKS.length >= 30);
  assert.equal(new Set(LOOKS.map((l) => l.name)).size, LOOKS.length);
  assert.equal(new Set(LOOKS.map((l) => JSON.stringify([l.top, l.legs]))).size, LOOKS.length);
  for (const l of LOOKS) { assert.ok(PEOPLE.includes(l.who), l.name); assert.ok(l.child ? l.size < 0.85 && l.size > 0.6 : l.size > 0.9 && l.size < 1.1, l.name); }
  assert.ok(LOOKS.filter((l) => l.child).length >= 5 && LOOKS.filter((l) => l.runs).length >= 3 && LOOKS.filter((l) => l.woman).length >= 8);
  assert.ok(new Set(LOOKS.map((l) => l.who)).size === PEOPLE.length, "every face is there");
});

// Nobody's avatar is in this repository, so a doll of tubes stands in for one, with a picture of five plain colors.
const JOINTS = { Hips: [0, 0.863, -0.013], Spine02: [0, 0.962, -0.01], Spine01: [0, 1.061, -0.01], Spine: [0, 1.163, -0.015], neck: [0, 1.222, -0.02], Head: [0, 1.325, 0], head_end: [0, 1.6, 0], headfront: [0, 1.4, 0.14] };
for (const [side, s] of [["Left", 1], ["Right", -1]]) Object.assign(JOINTS, { [`${side}Shoulder`]: [0.05 * s, 1.19, -0.02], [`${side}Arm`]: [0.161 * s, 1.18, -0.029], [`${side}ForeArm`]: [0.264 * s, 1.008, -0.03], [`${side}Hand`]: [0.407 * s, 0.846, -0.02], [`${side}UpLeg`]: [0.086 * s, 0.781, 0], [`${side}Leg`]: [0.125 * s, 0.45, 0.01], [`${side}Foot`]: [0.15 * s, 0.142, -0.01], [`${side}ToeBase`]: [0.175 * s, 0.049, 0.085] });
const NAMES = Object.keys(JOINTS), COLORS = { top: [255, 176, 0], legs: [31, 43, 69], shoe: [255, 255, 255], hair: [42, 26, 18], skin: [214, 160, 120] };
function doll() {
  const position = [], normal = [], bone = [], weight = [], uv = [], index = [], keys = Object.keys(COLORS);
  const tube = (a, b, r, on, color) => {
    const from = position.length / 3, x = new THREE.Vector3(...a), y = new THREE.Vector3(...b), d = y.clone().sub(x), g = new THREE.CylinderGeometry(r, r, d.length(), 16, 10), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), mid = x.clone().add(y).multiplyScalar(0.5);
    for (let i = 0; i < g.attributes.position.count; i++) { const p = new THREE.Vector3().fromBufferAttribute(g.attributes.position, i).applyQuaternion(turn).add(mid); position.push(...p); normal.push(...new THREE.Vector3().fromBufferAttribute(g.attributes.normal, i).applyQuaternion(turn)); bone.push(NAMES.indexOf(on), 0, 0, 0); weight.push(1, 0, 0, 0); uv.push((keys.indexOf(color) + 0.1 + 0.8 * g.attributes.uv.getX(i)) / keys.length, 0.1 + 0.8 * g.attributes.uv.getY(i)); }
    index.push(...[...g.index.array].map((i) => i + from));
  };
  const J = JOINTS;
  tube(J.Hips, J.neck, 0.13, "Spine01", "top"); tube(J.Head, [0, 1.5, 0], 0.12, "Head", "skin"); tube([0, 1.5, 0], [0, 1.66, 0], 0.13, "Head", "hair");
  for (const s of ["Left", "Right"]) { tube(J[`${s}Arm`], J[`${s}ForeArm`], 0.06, `${s}Arm`, "top"); tube(J[`${s}ForeArm`], J[`${s}Hand`], 0.05, `${s}ForeArm`, "top"); tube(J[`${s}Hand`], J[`${s}Hand`].map((v, i) => v + (v - J[`${s}ForeArm`][i]) * 0.6), 0.03, `${s}Hand`, "skin"); tube(J[`${s}UpLeg`], J[`${s}Leg`], 0.09, `${s}UpLeg`, "legs"); tube(J[`${s}Leg`], J[`${s}Foot`], 0.07, `${s}Leg`, "legs"); tube(J[`${s}Foot`], J[`${s}ToeBase`], 0.05, `${s}Foot`, "shoe"); }
  const width = 100, height = 8, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...COLORS[keys[Math.floor((x / width) * keys.length)]], 255], (y * width + x) * 4);
  return whole(bodyWork({ position: Float32Array.from(position), normal: Float32Array.from(normal), bone: Uint8Array.from(bone), weight: Float32Array.from(weight), index: Uint32Array.from(index) }, Float32Array.from(uv), NAMES, NAMES.map((n) => JOINTS[n]), { width, height, data }));
}

test("every look is a whole figure: no broken corner, everything on a bone, and simpler from farther away", () => {
  const body = doll();
  for (const look of LOOKS) {
    const { shape, uv, picture } = whole(dressWork(body, look)), n = shape.position.length / 3;
    assert.equal(uv.length, n * 2); assert.equal(picture.length, WIDE * WIDE * 4);
    for (const a of ["position", "normal", "weight", "color"]) assert.ok(shape[a].every(Number.isFinite), `${look.name}: ${a}`);
    assert.ok(shape.index.every((i) => i < n), look.name); assert.ok(shape.color.every((c) => c > -0.01 && c < 1.3), `${look.name}: colors`);
    for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) { w += shape.weight[i * 4 + k]; assert.ok(shape.bone[i * 4 + k] < 24); } assert.ok(Math.abs(w - 1) < 1e-3, `${look.name}: a corner hangs on nothing`); assert.ok(Math.hypot(...shape.position.subarray(i * 3, i * 3 + 3)) < 2.2, `${look.name}: a corner is far away`); }
    assert.ok(coarser(shape, 0.068).index.length < shape.index.length * 0.7, look.name);
  }
});

test("clothes have their colors where they belong", () => {
  const body = doll(), named = (n) => LOOKS.find((l) => l.name === n), at = (look, test) => { const { shape } = whole(dressWork(body, look)), out = []; for (let i = 0; i < body.what.length; i++) { const p = [0, 1, 2].map((k) => body.shape.position[i * 3 + k]); if (test(p)) out.push([0, 1, 2].map((k) => Math.round(shape.color[i * 3 + k] * 255))); } return out; };
  const near = (c, hex) => Math.hypot(c[0] - (hex >> 16), c[1] - ((hex >> 8) & 255), c[2] - (hex & 255)) < 12, runs = named("runs in shorts");
  const share = (l, hex) => l.filter((c) => near(c, hex)).length / l.length;
  assert.ok(share(at(runs, (p) => p[1] > 0.95 && p[1] < 1 && Math.abs(p[0]) < 0.14), runs.top.color) > 0.9, "a singlet on the belly");
  assert.ok(share(at(runs, (p) => p[1] > 0.4 && p[1] < 0.48 && Math.abs(p[0]) < 0.25), 0xd6a078) > 0.9, "bare knees");
  assert.ok(share(at(named("tee and jeans"), (p) => p[1] > 0.4 && p[1] < 0.48 && Math.abs(p[0]) < 0.25), 0xd6a078) < 0.02, "but not in jeans");
});
