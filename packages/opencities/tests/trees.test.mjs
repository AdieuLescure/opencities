import assert from "node:assert/strict";
import { statSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";
import * as THREE from "three";
import { BANYAN, LAYERED, SLENDER, COLUMN, CONE, LIVEOAK, OPEN, shapeFrom, shapeIn, shapeOf, speciesShape, OVAL, PALM, PARASOL, SPREADING, RED, ROUND, tallOf, SHAPES, UMBRELLA, USUAL, withShape } from "../src/engine/tree-shapes.mjs";
import { shapeTrees } from "../src/builder/tree-shapes.mjs";
import { treeGeometry, treeShapes } from "../src/engine/detail.ts";
import { closest, leafy, leavesOf, MOST } from "../src/engine/explore/leaves.ts";
import { levelsOf } from "../src/engine/explore/twigs.ts";
import { compare, sheet } from "./crowns.mjs";

test("a tree's height and shape share one number, and a file without shapes reads as before", () => {
  for (const [tall, shape] of [[30, USUAL], [360, SPREADING], [999, RED]]) assert.deepEqual([tallOf(withShape(tall, shape)), shapeIn(withShape(tall, shape))], [tall, shape]);
  assert.equal(withShape(85), 85);
  assert.equal(withShape(85, undefined), 85);
  // Three numbers a tree are kept as whole numbers up to 32767.
  assert.ok(withShape(999, SHAPES.length - 1) < 32768);
});

test("species get their shape from names as lists write them", () => {
  const names = { "Platanus x acerifolia - London planetree": SPREADING, "Platanus × hispanica": SPREADING, "Pinus strobus - eastern white pine": CONE, "Pinus pinea": PARASOL, "x Hesperotropsis leylandii": CONE, "Betula pendula": SLENDER, "Betula nigra - river birch": ROUND, "Salix babylonica": ROUND, "Tilia cordata - littleleaf linden": OVAL, "Gleditsia triacanthos var. inermis": LAYERED, "Eucalyptus saligna": OPEN, "Prunus cerasifera": RED, "Prunus ''Kanzan''": ROUND, "Fagus sylvatica Atropunicea": RED, "Cupressus sempervirens": COLUMN, "Cupressus arizonica": CONE, "Populus nigra Italica": COLUMN, "Populus nigra": ROUND, "Livistona australis": PALM, Acer: ROUND, "Unknown - Unknown": USUAL, "Non spécifié": USUAL, "": USUAL };
  for (const [name, shape] of Object.entries(names)) assert.equal(shapeOf(name), shape, name);
  assert.equal(shapeOf(undefined), USUAL);
  assert.equal(shapeFrom({ leaf_type: "needleleaved" }), CONE);
  assert.equal(shapeFrom({ leaf_type: "broadleaved", species: "Platanus x hispanica" }), SPREADING);
  assert.equal(shapeFrom({ natural: "tree" }), USUAL);
});

test("wide crowns and stone pines keep their shape through a tree file", () => {
  for (const [shape, ...names] of [
    [UMBRELLA, "Samanea saman", "Albizia saman", "Enterolobium cyclocarpum", "Monkeypod"],
    [PARASOL, "Pinus pinea L.", "Italian stone pine"],
    [BANYAN, "Ficus benghalensis", "Ficus microcarpa :: Indian Laurel", "Ficus macrophylla"],
    [LIVEOAK, "Quercus virginiana", "Quercus agrifolia", "Coast live oak"],
  ]) for (const name of names) {
    const [stored] = Int16Array.of(withShape(172, shapeOf(name)));
    assert.deepEqual([shapeIn(stored), tallOf(stored)], [shape, 172], name);
  }
  assert.equal(shapeOf("Ficus carica"), ROUND);
  assert.equal(shapeOf("Albizia julibrissin"), LAYERED);
  for (const missing of ["NA", "Arecaceae", "Tilia spec.", "Pinus spp", "Planting site (cut)"]) assert.equal(speciesShape(missing), USUAL);
  assert.equal(speciesShape("Populus nigra", "Italica"), COLUMN);
});

test("only the shape of a tree changes, and only where a known one is close", () => {
  const rows = Int16Array.from([0, 0, 120, 100, 100, 90, -7, 4, 2085]), named = shapeTrees(rows, [[2, 1, SPREADING], [5, 1, PALM], [-7, 4, USUAL], [110, 100, PALM]]);
  assert.deepEqual([...named], [0, 0, 120 + 1000 * SPREADING, 100, 100, 90, -7, 4, 85]);
});

test("a surveyed trunk and a treetop must each be nearest to the other, then agree on height past 3 m", () => {
  const rows = Int16Array.from([0, 0, 50, 10, 0, 100, 60, 0, 135, 120, 0, 136, 180, 0, 90, 240, 0, 90]);
  const named = shapeTrees(rows, [[6, 0, PALM, 40], [44, 0, UMBRELLA, 10], [127, 0, BANYAN, 10], [128, 0, PALM, 13], [196.1, 0, PALM, 9], [234, 0, LIVEOAK, NaN]], true);
  assert.deepEqual([...named], [0, 0, 50, 10, 0, withShape(100, PALM), 60, 0, withShape(135, UMBRELLA), 120, 0, 136, 180, 0, 90, 240, 0, withShape(90, LIVEOAK)]);
  // Neither tie is a reason to guess. Keep the shape from the map.
  const tied = Int16Array.from([0, 0, 90, 6, 0, 100, 50, 0, withShape(110, ROUND)]);
  assert.deepEqual(shapeTrees(tied, [[3, 0, PALM, 9], [48, 0, OPEN, 11], [52, 0, RED, 11]], true), tied);
});

test("a walker sees only the nearest planted trees, with their exact ground and turn", () => {
  const group = (x, y, turn) => ({ geometry: { attributes: { aTree: new THREE.Float32BufferAttribute([x, 0, 11, turn], 4), aGround: new THREE.Float32BufferAttribute([y, 0.1, 0], 3) } } });
  const cells = new Set([{ middle: new THREE.Vector3(-400, 0, 400), near: [group(-1, 55, 0.25), group(-4, 20, 0.5)] }, { middle: new THREE.Vector3(400, 0, 400), near: [group(2, 21, 0.75), group(50, 20, 0)] }]);
  const { found, edge } = closest({ cells }, new THREE.Vector3(0, 20, 0), 2);
  assert.deepEqual(found.map(({ tree, ground, i }) => [tree.getX(i), ground.getX(i), tree.getW(i)]), [[2, 21, 0.75], [-4, 20, 0.5]]);
  assert.equal(edge, Math.hypot(1, 35));
});

test("a phone grows only nearby kinds, keeping unfinished trees plain and both round variants stable", async (t) => {
  const motion = { matches: false }, urls = [];
  globalThis.matchMedia = () => motion;
  globalThis.document = { createElement: () => ({ getContext: () => ({
    drawImage() {}, getImageData: (_x, _y, w, h) => ({ data: new Uint8Array(w * h * 4).fill(255) }),
  }) }) };
  t.after(() => { delete globalThis.matchMedia; delete globalThis.document; });
  t.mock.method(performance, "now", () => 0);
  t.mock.method(THREE.ImageLoader.prototype, "loadAsync", async (url) => {
    urls.push(url);
    return url.includes("bark") ? { width: 128, height: 1024 } : { width: 512, height: 512 };
  });
  const spots = Array.from({ length: 17 }, (_, i) => [i + 1, 0, i === 16 ? 312 : i > 1 ? 212 : 12, i === 1 ? 0.135 : 0.137]);
  const [near] = treeShapes().sort(Float32Array.from(spots.flat()), new Float32Array(51));
  const cell = { middle: new THREE.Vector3(), near: near.map(({ spots, feet }) => ({ geometry: { attributes: { aTree: spots, aGround: feet } } })) };
  const uWalker = { value: new THREE.Vector4(0, 0, 0, 0) }, scene = new THREE.Scene(), grove = { cells: new Set([cell]), usual: ROUND, change: 0, uWalker };
  const leaves = leavesOf({ scene, grove, skin: {}, closeUp: { small: true } }, { getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }) });
  const follow = () => leaves.follow(new THREE.Vector3(), 0.1);
  follow();
  assert.equal(uWalker.value.w, 0);
  await new Promise((go) => setImmediate(go));
  assert.ok(urls.length === 3 && urls.every((url) => url.endsWith("-small.webp")));
  follow();
  assert.equal(scene.children.length, 1);
  assert.ok(uWalker.value.w > 0 && uWalker.value.w < 2);
  follow();
  assert.equal(scene.children.length, 2);
  const [first, second] = scene.children;
  assert.notDeepEqual(first.geometry.attributes.position.array, second.geometry.attributes.position.array);
  follow();
  assert.deepEqual(scene.children.map((m) => m.geometry.instanceCount), [1, 1, 14]);
  assert.ok(first.material.alphaToCoverage && first.material.uniforms.uWind.value > 0);
  motion.matches = true;
  grove.cells.clear(); grove.change++;
  follow();
  assert.equal(first.material.uniforms.uWind.value, 0);
  assert.ok(scene.children.every((m) => !m.visible));
  grove.cells.add(cell); grove.change++;
  follow();
  assert.equal(scene.children.length, 3);
  assert.equal(first.geometry.attributes.aTree.getX(0), 1);
  let freed = 0;
  for (const key of ["uTwigs", "uSlopes", "uBark"]) first.material.uniforms[key].value.addEventListener("dispose", () => freed++);
  leaves.dispose();
  assert.equal(freed, 3);
  assert.equal(scene.children.length, 0);
  assert.equal(uWalker.value.w, 0);
});

test("leafy trees stay under the triangle budget even in a grove of the heaviest kind", () => {
  for (const [shape, name] of SHAPES.entries()) {
    const g = leafy(shape, shape === ROUND ? 1 : 0), triangles = g.index.count / 3, { aLeaf, aOffset, uv } = g.attributes;
    assert.ok(triangles >= 700 && triangles <= 1800 && triangles * MOST < 70000, `${name}: ${triangles}`);
    assert.ok(aLeaf.array.some((a) => !a) && aLeaf.array.some((a) => a > 0.5), name);
    for (let i = aLeaf.array.findIndex((v) => v > 0); i < aLeaf.count; i++) assert.ok(Math.hypot(aOffset.getX(i), aOffset.getY(i), aOffset.getZ(i)) < 0.5, name);
    // A strip crossing into the next picture would give both the wrong leaves and the wrong slope.
    const tile = (i) => Math.floor(uv.getX(i) * 4) + Math.floor(uv.getY(i) * 4) * 4;
    for (let i = 0; i < g.index.count; i += 3) {
      const [a, b, c] = g.index.array.subarray(i, i + 3);
      if (aLeaf.getX(a)) assert.ok(tile(a) === tile(b) && tile(b) === tile(c), name);
      const area = (uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) - (uv.getY(b) - uv.getY(a)) * (uv.getX(c) - uv.getX(a));
      assert.ok(Math.abs(area) > 0, `${name}: no slope directions`);
    }
    g.dispose();
  }
});

const drive = (name) => new URL(`../../../site/public/drive/${name}.webp`, import.meta.url).pathname;

test("the two sizes of the tree pictures fit the download and graphics budgets, including mipmaps", async () => {
  let bytes = 0;
  for (const small of [false, true]) {
    const size = small ? 512 : 1024;
    let memory = 0;
    for (const name of ["leaves", "leaves-n", "bark"]) {
      const file = drive(name + (small ? "-small" : "")), { width, height } = await sharp(file).metadata();
      bytes += statSync(file).size;
      assert.deepEqual([width, height], name === "bark" ? [size / 4, size * 2] : [size, size]);
      memory += width * height * 4 * 4 / 3;
    }
    assert.ok(memory <= (small ? 7 : 25) * 1e6);
  }
  assert.ok(bytes <= 700000, `${bytes} bytes`);
});

for (const suffix of ["", "-small"]) test(`the ${suffix ? "phone " : ""}twig picture keeps its gaps at each smaller size, with leaf color in clear pixels`, async () => {
  const { data, info } = await sharp(drive(`leaves${suffix}`)).raw().toBuffer({ resolveWithObject: true });
  const levels = await levelsOf(data, info.width);
  const cover = ({ data, width }) => {
    let n = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] >= 128) n++;
      else if (!data[i] && !data[i - 2]) assert.fail(`Black edge at ${width}`);
    }
    return n / (width * width);
  };
  const full = cover(levels[0]);
  assert.ok(full > 0.1 && full < 0.4);
  for (const level of levels.slice(1)) assert.ok(Math.abs(cover(level) - full) <= 0.01 + 0.5 / level.width ** 2, `${level.width} pixels`);
  const counts = ({ width, data }) => {
    const n = new Uint32Array(16);
    for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] >= 128) {
      n[Math.floor(y * 4 / width) * 4 + Math.floor(x * 4 / width)]++;
    }
    return n;
  };
  const original = counts(levels[0]);
  for (const level of levels.filter((l) => l.width >= 32)) {
    assert.deepEqual(counts(level), original.map((n) => Math.round(n * (level.width / info.width) ** 2)));
  }
});

test("from 15 m at eye height the crown is full but lets sky through, without changing its color", async () => {
  const levels = await sheet();
  for (const [shape, name] of SHAPES.entries()) {
    const [low, high] = shape === OPEN ? [60, 70] : [UMBRELLA, PARASOL, LAYERED, SLENDER].includes(shape) ? [72, 82]
      : shape === PALM ? [60, 80] : shape === COLUMN ? [85, 98] : shape === CONE ? [80, 92] : [80, 88];
    const { share, gain, lit } = compare(shape, levels, 0.137, 12, 420);
    assert.ok(share * 100 >= low && share * 100 <= high, `${name}: ${(100 * share).toFixed(1)}% leaves`);
    assert.ok(Math.abs(gain - 1) < 0.04, `${name}: ${gain} times the base color`);
    assert.ok(lit.every((n) => Math.abs(n - 1) < 0.07), `${name}: lit RGB ratios ${lit}`);
  }
  const other = compare(ROUND, levels, 0.135, 12, 420);
  assert.ok(other.share >= 0.8 && other.share <= 0.88 && Math.abs(other.gain - 1) < 0.04 && other.lit.every((n) => Math.abs(n - 1) < 0.07));
});

test("up close on a phone, foliage has gaps but no bare crowns", async () => {
  const levels = await sheet(true);
  for (const [shape, name] of SHAPES.entries()) {
    const { share } = compare(shape, levels, 0.137, 12, 320, 6);
    assert.ok(share > 0.5 && share < 0.98, `${name}: ${(100 * share).toFixed(1)}% leaves`);
  }
});

test("every shape has a shape one meter tall, no heavier than the usual tree", () => {
  const most = treeGeometry(true).attributes.position.count;
  for (let shape = 1; shape < SHAPES.length; shape++) {
    const g = treeGeometry(true, shape);
    g.computeBoundingBox();
    assert.ok(g.boundingBox.min.y > -0.02 && g.boundingBox.max.y > 0.9 && g.boundingBox.max.y < 1.1, `${SHAPES[shape]} reaches from ${g.boundingBox.min.y} to ${g.boundingBox.max.y}`);
    assert.ok(g.attributes.position.count <= most, `${SHAPES[shape]} has ${g.attributes.position.count} corners, over ${most}`);
    assert.ok([...g.attributes.normal.array].every(Number.isFinite));
  }
});

test("trees are sorted by shape, and a place without shapes is still drawn in one go", () => {
  const spots = (...tall) => Float32Array.from(tall.flatMap((t, i) => [i, i, t, 0.5])), feet = (n) => new Float32Array(n * 3);
  for (const conifers of [false, true]) {
    const [near, far] = treeShapes(conifers).sort(spots(10, 12, 9), feet(3));
    assert.deepEqual([near.length, far.length, near[0].count], [1, 1, 3]);
    assert.deepEqual([...near[0].spots.array], [...spots(10, 12, 9)]);
  }
  const [near, far] = treeShapes().sort(spots(10, 612, 109, 310), feet(4));
  // The round tree the file names joins the usual ones. From far away all four share a shape.
  assert.deepEqual([near.map((g) => g.count).sort(), far.length], [[1, 1, 2], 1]);
  assert.equal(near.find((g) => g.count === 2).spots.array[6], 9);
  assert.equal(treeShapes(true).sort(spots(10, 110), feet(2))[1].length, 2);
});
