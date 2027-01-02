import test from "node:test";
import assert from "node:assert/strict";
import { buildingFragment } from "../src/engine/shaders.ts";

/** What is left of a shader for one set of defines. It knows #ifdef, #ifndef, #else, #endif and `defined(X) && defined(Y)`, which is all that the building shader uses. */
function chosen(code, defines) {
  const open = [], out = [];
  for (const line of code.split("\n")) {
    const word = /^\s*#(ifdef|ifndef|if|else|endif)\b(.*)/.exec(line);
    if (!word) { if (open.every(Boolean)) out.push(line.replace(/\/\/.*/, "")); continue; }
    const [, kind, rest] = word;
    if (kind === "endif") open.pop();
    else if (kind === "else") open.push(!open.pop());
    else if (kind === "if") open.push([...rest.matchAll(/defined\((\w+)\)/g)].every((m) => defines.has(m[1])));
    else open.push(defines.has(rest.trim()) === (kind === "ifdef"));
  }
  return out.join("\n");
}

test("every kind of building, also a landmark seen from far away, names only what its own shader has", () => {
  const options = ["SURFACES", "MODEL", "PHOTO", "FRENCH", "SHARP", "MATTER", "SUNNY", "PAINT"];
  for (let bits = 0; bits < 2 ** options.length; bits++) {
    const on = new Set(options.filter((_, i) => bits & (1 << i)));
    const code = chosen(buildingFragment, on), body = code.slice(code.indexOf("void main()"));
    for (const name of ["dx", "dy"]) {
      const used = body.search(new RegExp(`\\b${name}\\b`)), made = body.search(new RegExp(`\\b(vec3 dx = [^;]*, )?(vec3 )?${name} = dFd`));
      if (used >= 0) assert.ok(made >= 0 && made <= used, `${name} with ${[...on].join(" ") || "nothing"}`);
    }
  }
});
