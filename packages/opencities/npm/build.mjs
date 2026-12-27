// Makes the npm package in packages/opencities/dist: the viewer, ready to use, with its own three.js.
// The engine turns off three.js's color management, so sharing a copy would change the colors of the page's other scenes.
// Publish that folder, never this one: npm publish ./packages/opencities/dist --access public
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, "../../.."), out = join(here, "../dist");
const { version, description, license } = JSON.parse(readFileSync(join(here, "../package.json"), "utf8"));

execFileSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", join(here, "tsconfig.json")], { stdio: "inherit" });

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const banner = { js: `/*! OpenCities ${version}, https://opencities.dev | MIT License, (c) 2026 William Zhu and OpenCities contributors, see LICENSE | City data: ODbL, visible credit required, see ATTRIBUTION.md */` };
const { metafile } = await build({ entryPoints: { index: join(here, "index.ts") }, bundle: true, splitting: true, minify: true, format: "esm", target: "es2022", outdir: out, chunkNames: "viewer/[name]-[hash]", banner, metafile: true, absWorkingDir: root, logLevel: "warning" });

writeFileSync(join(out, "index.d.ts"), `${readFileSync(join(here, "types.ts"), "utf8").replace(/^\/\/.*\n/, "")}export declare const mountCity: MountCity;\nexport declare const listPlaces: ListPlaces;\n`);
cpSync(join(here, "README.md"), join(out, "README.md"));
for (const file of ["LICENSE", "ATTRIBUTION.md", "DATA-LICENSE.md"]) cpSync(join(root, file), join(out, file));

// Whatever else is inside the files keeps its own license.
const inside = [...new Set(Object.keys(metafile.inputs).flatMap((f) => f.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1] ?? []))].sort();
writeFileSync(join(out, "THIRD-PARTY.md"), `# Included software\n\n${inside.map((name) => `## ${name} ${JSON.parse(readFileSync(join(root, "node_modules", name, "package.json"), "utf8")).version}\n\n${readFileSync(join(root, "node_modules", name, "LICENSE"), "utf8").trim()}\n`).join("\n")}`);

writeFileSync(join(out, "package.json"), `${JSON.stringify({
  name: "opencities", version, description, license, type: "module", sideEffects: false,
  author: "William Zhu and OpenCities contributors", homepage: "https://opencities.dev",
  repository: { type: "git", url: "git+https://github.com/william-wei-zhu/opencities.git", directory: "packages/opencities" },
  bugs: "https://github.com/william-wei-zhu/opencities/issues",
  keywords: ["3d", "city", "cities", "map", "openstreetmap", "threejs", "webgl", "buildings", "national-parks", "digital-twin"],
  exports: { ".": { types: "./index.d.ts", default: "./index.js" }, "./package.json": "./package.json" },
  types: "./index.d.ts",
  files: ["index.js", "index.d.ts", "viewer", "ATTRIBUTION.md", "DATA-LICENSE.md", "THIRD-PARTY.md"],
}, null, 2)}\n`);
console.log(`opencities ${version} is in packages/opencities/dist, with ${inside.join(", ")} inside`);
