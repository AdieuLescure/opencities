import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { checkAddress, TAKEN as CHECKED } from "../../packages/opencities/src/check.mjs";
import { fullName, placeIn, search, where } from "../src/lib/brand.ts";
import { countryNames, withoutCountry } from "../src/lib/countries.ts";
import { addressIn, DEV, LANGUAGES, OTHERS, PAGES, pathOf, readAddress, TAKEN } from "../src/lib/language.ts";
import { MOVED } from "../src/lib/moved.ts";
import { badgeOf } from "../src/lib/tour.ts";

const root = new URL("../../places/", import.meta.url), names = (dir) => readdirSync(dir).filter((f) => !f.startsWith("."));
const places = names(root).flatMap((c) => names(new URL(`${c}/`, root)).map((p) => JSON.parse(readFileSync(new URL(`${c}/${p}/place.json`, root), "utf8"))));
const { pathToRegexp, compile } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp");
/** Where an old address leads. The same matcher as the site's own. */
const moved = (path) => { for (const [from, to] of MOVED) { const keys = [], m = pathToRegexp(from, keys, { strict: true, sensitive: false, delimiter: "/" }).exec(path); if (m) return compile(to, { validate: false })(Object.fromEntries(keys.map((k, i) => [k.name, m[i + 1]]))); } return null; };

test("a title loses its country, and nothing else", () => {
  for (const [said, shown] of [["Add Fengyuan, Taichung, Taiwan", "Add Fengyuan, Taichung"], ["Nazaré, Portugal", "Nazaré"], ["Boston, Massachusetts, United States", "Boston, Massachusetts"], ["Atlanta, Georgia", "Atlanta, Georgia"], ["Add Mexico City", "Add Mexico City"], ["Fix the walls, and add trees", "Fix the walls, and add trees"], ["東京、日本", "東京"], ["Add Jerusalem, Israel", "Add Jerusalem"], ["Add Jerusalem, Palestine", "Add Jerusalem"]]) assert.equal(withoutCountry(said), shown);
});
test("the words of the site never ask for a country", () => {
  for (const l of Object.keys(LANGUAGES)) {
    const words = JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), "utf8"));
    assert.deepEqual(Object.keys(words).filter((k) => /country/.test(k)), [], l);
    assert.ok(!/Natural Earth/.test(words["about.licenses.text"]), l);
  }
  for (const [k, said] of Object.entries(JSON.parse(readFileSync(new URL("../src/i18n/en.json", import.meta.url), "utf8")))) assert.ok(!/\bcountr(y|ies)\b/i.test(said), k);
});
test("every old address leads to its page", () => {
  for (const { id } of places) {
    const slug = id.split("/")[1];
    assert.equal(moved(`/${id}`), pathOf(id));
    assert.equal(moved(`/tours/${id}`), badgeOf("en", id).page);
    assert.equal(moved(`/badges/${id}.jpg`), badgeOf("en", id).image);
    assert.equal(moved(`/contributors/ana-1/${id}`), `/contributors/ana-1/${slug}`);
    assert.equal(moved(`/certificates/ana-1/${id}.jpg`), `/certificates/ana-1/${slug}.jpg`);
    for (const l of OTHERS) {
      assert.equal(moved(`/${l}/${id}`), addressIn(l, pathOf(id)));
      assert.equal(moved(`/tours/${l}/${id}`), badgeOf(l, id).page);
      assert.equal(moved(`/badges/${l}/${id}.jpg`), `/badges/${slug}/${l}.jpg`);
      assert.deepEqual(readAddress(addressIn(l, pathOf(id))), { language: l, rest: pathOf(id) });
    }
  }
});
test("no new address is taken for an old one", () => {
  for (const { id } of places) for (const path of [pathOf(id), badgeOf("en", id).page, `/contributors/ana/${id.split("/")[1]}`, `/certificates/ana/${id.split("/")[1]}.jpg`, `/badges/${id.split("/")[1]}.jpg`, `/places/${id}/preview.jpg`, ...OTHERS.flatMap((l) => [addressIn(l, pathOf(id)), badgeOf(l, id).page, `/badges/${id.split("/")[1]}/${l}.jpg`])]) assert.equal(moved(path), null, path);
  for (const l of OTHERS) for (const page of PAGES) assert.equal(moved(`/${l}/${page}`), null);
  assert.equal(moved("/contributors/ana/31"), null);
  assert.deepEqual([moved("/dev"), readAddress("/dev")], [null, null]);
  for (const page of DEV) {
    assert.deepEqual([moved(`/${page}`), readAddress(`/${page}`)], [null, { language: null, rest: `/${page}` }]);
    for (const l of OTHERS) assert.deepEqual([addressIn(l, `/${page}`), moved(`/${l}/${page}`), readAddress(`/${l}/${page}`)], [`/${l}/${page}`, null, { language: l, rest: `/${page}` }]);
  }
});
test("a place's address is its own", () => {
  assert.deepEqual([...PAGES, ...TAKEN].sort(), [...CHECKED].sort());
  for (const dir of ["../src/app/", "../public/"]) for (const f of names(new URL(dir, import.meta.url))) if (!f.startsWith("[") && statSync(new URL(dir + f, import.meta.url)).isDirectory()) assert.ok(CHECKED.includes(f), `${f} is a page or folder of the site, so add it to TAKEN`);
  const says = (id, more = {}) => checkAddress({ id, region: "Maine", country: "United States", ...more }, ["us/portland", id]).length;
  assert.deepEqual([says("us/portland"), says("us/portland-maine"), says("gb/portland"), says("us/use"), says("us/dev"), says("fr/eu"), says("us/x-town", { region: "United States" })], [0, 0, 1, 1, 1, 1, 1]);
});
