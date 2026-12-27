import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { streetsOf } from "../src/engine/explore/streets.ts";

test("rounded T junctions carry rain and paving attributes for every vertex", () => {
  const scene = new THREE.Scene();
  const streets = streetsOf(scene, [[10,-140,0,140,0],[8,0,0,0,120]], [], (x,z) => x*.01 + z*.02, {defines:{}, uniforms:{}});
  try {
    streets.paths({walk:[], plazas:[[-12,-12,12,-12,12,12,-12,12]], cycles:[], blue:[]});
    streets.follow(0,0,[]);
    for (const {geometry:g} of scene.children) {
      const count = g.attributes.position.count;
      for (const name of ["aLie","aWay","aAlong","aRoad"]) {
        assert.equal(g.attributes[name].count, count, name);
        assert(g.attributes[name].array.every(Number.isFinite));
      }
      assert(g.index.array.every(i => i < count));
    }
    const curb = scene.children[0].geometry.attributes.position;
    assert(Math.abs((curb.getY(1)-curb.getY(0))*.002-.16)<.003);
  } finally { streets.dispose(); }
});
