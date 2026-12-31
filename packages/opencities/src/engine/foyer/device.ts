/** The phone in both hands, as whoever holds it sees it. It hangs on the camera, and the page puts the game where its screen is. */
import * as THREE from "three";
import { pixelsOf } from "../explore/folk.ts";
import { handSkin, NAIL, nailSkin, PHONE, sleeveSkin } from "./hand.ts";

export type Rect = { x: number; y: number; width: number; height: number };
type C = [number, number, number];

/** The color of someone's hands and of their sleeves, from the picture they wear. */
function colorsOf(body: THREE.Object3D): { skin: C; cloth: C } {
  const skin: C[] = [], cloth: C[] = [], middle = (l: C[], or: C): C => (l.length < 5 ? or : ([0, 1, 2].map((k) => l.map((c) => c[k]).sort((a, b) => a - b)[l.length >> 1]) as C));
  body.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return; const map = (o.material as THREE.MeshLambertMaterial).map, picture = map && pixelsOf(map), uv = o.geometry.getAttribute("uv"), index = o.geometry.getAttribute("skinIndex"), weight = o.geometry.getAttribute("skinWeight"); if (!picture || !uv || !index) return;
    const hands = new Set<number>(), arms = new Set<number>(); o.skeleton.bones.forEach((b, i) => { if (/Hand$/.test(b.name)) hands.add(i); else if (/Arm$/.test(b.name)) arms.add(i); });
    const yellow = (c: C) => Math.hypot(c[0] - 1, c[1] - 0.69, c[2]) < 0.35, white = (c: C) => Math.min(...c) > 0.9;
    for (let i = 0; i < uv.count; i++) { if (weight.getX(i) < 0.8) continue; const wrap = (v: number) => v - Math.floor(v), at = (Math.floor(wrap(uv.getY(i)) * picture.height) * picture.width + Math.floor(wrap(uv.getX(i)) * picture.width)) * 4, c: C = [picture.data[at] / 255, picture.data[at + 1] / 255, picture.data[at + 2] / 255], b = index.getX(i); if (hands.has(b) && !yellow(c) && !white(c)) skin.push(c); else if (arms.has(b)) cloth.push(c); }
  });
  return { skin: middle(skin, [0.86, 0.66, 0.54]), cloth: middle(cloth, [0.96, 0.7, 0.12]) };
}

const rounded = (x: number, y: number, r: number) => { const s = new THREE.Shape(); s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false); return s; };

export function deviceOf(camera: THREE.Camera, body: THREE.Object3D) {
  const group = new THREE.Group(), owned: { dispose(): void }[] = [], { x, y, z, screen } = PHONE; group.visible = false; camera.add(group);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = group) => { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; to.add(mesh); owned.push(g, m); return mesh; };
  // The phone: a frame of dark metal, black glass, and a screen that is dark until the game is there.
  const frame = new THREE.ExtrudeGeometry(rounded(x - 0.0012, y - 0.0012, 0.0098), { depth: z * 2 - 0.0024, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 4, curveSegments: 14 }); frame.translate(0, 0, -z + 0.0012);
  add(frame, new THREE.MeshPhongMaterial({ color: "#3a3e46", specular: "#8f969f", shininess: 60 }));
  add(new THREE.ShapeGeometry(rounded(x - 0.0016, y - 0.0016, 0.0094), 14), new THREE.MeshPhongMaterial({ color: "#0b0c0f", specular: "#15171b", shininess: 40 })).position.z = z + 0.0001;
  add(new THREE.ShapeGeometry(rounded(screen.x, screen.y, 0.0022), 6), new THREE.MeshBasicMaterial({ color: "#10131a" })).position.z = z + 0.0002;
  const lens = add(new THREE.CircleGeometry(0.0016, 20), new THREE.MeshBasicMaterial({ color: "#1b2233" })); lens.position.set(-x + 0.0066, y - 0.009, z + 0.0003);
  for (const [at, long] of [[0.03, 0.011], [0.05, 0.007]]) add(new THREE.BoxGeometry(long, 0.0012, 0.0026), new THREE.MeshPhongMaterial({ color: "#2f333a", specular: "#777d86" })).position.set(at, y + 0.0003, 0);

  const { skin, cloth } = colorsOf(body), hands: THREE.Group[] = [], flesh = new THREE.MeshPhongMaterial({ vertexColors: true, specular: "#2a1f1a", shininess: 14 }), fabric = new THREE.MeshLambertMaterial({ vertexColors: true });
  const shapeOf = (s: ReturnType<typeof handSkin>, paint: (x: number, y: number, z: number, n: C) => C, flip: boolean) => {
    const g = new THREE.BufferGeometry(), position = s.position.slice(), normal = s.normal.slice(), index = s.index.slice(), color = new Float32Array(position.length);
    for (let i = 0; i < position.length; i += 3) color.set(paint(position[i], position[i + 1], position[i + 2], [normal[i], normal[i + 1], normal[i + 2]]), i);
    if (flip) { for (let i = 0; i < position.length; i += 3) { position[i] *= -1; normal[i] *= -1; } for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]]; }
    g.setAttribute("position", new THREE.BufferAttribute(position, 3)); g.setAttribute("normal", new THREE.BufferAttribute(normal, 3)); g.setAttribute("color", new THREE.BufferAttribute(color, 3)); g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
  };
  const step = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, grain = (px: number, py: number, pz: number) => { const s = Math.sin(px * 9127 + py * 7331 + pz * 5113) * 43758.5; return s - Math.floor(s); };
  const [wx, wy] = (() => { const [a, b] = NAIL.way; return [a, b]; })();
  const paintSkin = (px: number, py: number, pz: number, n: C): C => {
    const dx = px - NAIL.x, dy = py - NAIL.y, along = dx * wx + dy * wy, across = dx * wy - dy * wx, edge = (Math.abs(along / NAIL.long) ** 2.7 + Math.abs(across / NAIL.wide) ** 2.7) ** (1 / 2.7), top = step(0.3, 0.6, n[2]), rim = Math.exp(-(((edge - 1.1) / 0.16) ** 2)) * top * 0.24;
    // Redder over the joints and at the tip of the thumb, with two folds over the joint, and a little uneven like skin is.
    const joint = Math.exp(-(((px - 0.0895) / 0.006) ** 2 + ((py - 0.0015) / 0.006) ** 2 + ((pz - 0.0195) / 0.008) ** 2)), t = (px - 0.0895) * wx + (py - 0.0015) * wy, fold = joint * (Math.exp(-((t / 0.0007) ** 2)) + 0.7 * Math.exp(-(((t - 0.0024) / 0.0006) ** 2))) * 0.22, red = 0.5 * joint + 0.35 * Math.exp(-((Math.hypot(px - 0.0788, py - 0.0172) / 0.009) ** 2)), k = 0.97 + 0.05 * grain(px, py, pz) - fold - rim;
    const c: C = [skin[0] * k * (1 + 0.03 * red), skin[1] * k * (1 - 0.07 * red), skin[2] * k * (1 - 0.08 * red)];
    return c;
  };
  const paintCloth = (px: number, py: number, pz: number): C => { const down = (px - 0.1395) * 0.39 - (py + 0.113) * 0.92, cuff = step(0.0165, 0.015, down), rib = cuff * (0.5 + 0.5 * Math.sin(Math.atan2(pz - 0.016, px - 0.143) * 46)) * 0.14, k = (0.94 + 0.05 * grain(px, py, pz) - rib) * (1 - 0.16 * Math.exp(-(((down - 0.0165) / 0.0014) ** 2))); return [cloth[0] * k, cloth[1] * k, cloth[2] * k]; };
  const handly = handSkin(), sleeved = sleeveSkin(), nailed = nailSkin(), polish = new THREE.MeshPhongMaterial({ vertexColors: true, specular: "#2c2522", shininess: 30, side: THREE.DoubleSide });
  let corner_ = 0; const paintNail = (): C => { const i = corner_++ % nailed.ring.length, a = nailed.along[i], tip = step(0.74, 0.82, a), moon = step(-0.5, -0.7, a), k = 1 - 0.16 * step(0.8, 1, nailed.ring[i]); return [0, 1, 2].map((j) => { const v = skin[j] + ([1, 0.86, 0.82][j] - skin[j]) * (0.42 + 0.25 * moon); return (v + ([0.96, 0.94, 0.89][j] - v) * tip * 0.85) * k; }) as C; }; owned.push(flesh, fabric, polish);
  for (const flip of [false, true]) { const hand = new THREE.Group(); for (const [s, p, m] of [[handly, paintSkin, flesh], [sleeved, paintCloth, fabric], [nailed, paintNail, polish]] as const) { const g = shapeOf(s, p, flip), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; hand.add(mesh); owned.push(g); } group.add(hand); hands.push(hand); }

  let time = 0; const corner = new THREE.Vector3();
  return {
    /** `up` is how far the phone is in front of the eyes, from 0 to 1. */
    step(dt: number, up: number, eye: THREE.PerspectiveCamera) {
      group.visible = up > 0; if (!group.visible) return; time += dt;
      // As close as its screen fits, with a little room for the hands.
      const high = Math.tan((eye.fov * Math.PI) / 360), far = Math.max(screen.x / (0.72 * high * eye.aspect), screen.y / (0.83 * high)), down = 1 - up;
      group.position.set(0, -down * 0.2 * (far / 0.12), -far - z + down * 0.02); group.rotation.set(-down * 0.95, 0, down * 0.12);
      // The thumbs are never quite still.
      hands.forEach((h, i) => { h.rotation.z = (i ? -1 : 1) * 0.006 * Math.sin(time * 1.3 + i * 2); h.position.y = 0.0004 * Math.sin(time * 0.9 + i); });
    },
    /** Where the screen is on the page, in pixels, for a picture of that size. */
    rect(eye: THREE.PerspectiveCamera, size: { x: number; y: number }): Rect {
      group.updateWorldMatrix(true, false); const at = (sx: number, sy: number) => { corner.set(sx * screen.x, sy * screen.y, z + 0.0002).applyMatrix4(group.matrixWorld).project(eye); return [((corner.x + 1) / 2) * size.x, ((1 - corner.y) / 2) * size.y]; }, [x0, y0] = at(-1, 1), [x1, y1] = at(1, -1);
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    },
    dispose() { group.removeFromParent(); for (const o of owned) o.dispose(); },
  };
}
