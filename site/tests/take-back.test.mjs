// Finds the change that broke main, and takes it back only when nothing speaks against it.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { changed, kind, next, pathOf, read, refuse, same, undo } from "../scripts/take-back.mjs";

const pass = (sha, more) => ({ sha, passed: true, attempt: 1, at: 1, ...more }), fail = (sha, more) => ({ sha, failed: true, attempt: 2, again: ["tests: npm test"], at: 10, url: "u", ...more }), asked = (sha) => pass(sha, { asked: true, at: 20 });

test("a clear culprit failed twice, and the version before it still passes", () => {
  assert.equal(next(["a", "b"], [fail("b", { attempt: 1 })]).rerun.sha, "b");
  assert.deepEqual(next(["a", "b"], [fail("b")]), { check: "a" });
  assert.deepEqual(next(["a", "b"], [fail("b"), pass("a", { asked: true, at: 5 })]), { check: "a" });
  const { culprit, before } = next(["a", "b"], [fail("b"), asked("a")]);
  assert.deepEqual([culprit.sha, before], ["b", "a"]);
});
test("several merges between two checks are halved until one is left", () => {
  const path = ["a", "b", "c", "d", "e"];
  assert.deepEqual(next(path, [fail("e")]), { check: "c" });
  assert.deepEqual(next(path, [fail("e"), asked("c")]), { check: "d" });
  assert.equal(next(path, [fail("e"), asked("c"), asked("d")]).culprit.sha, "e");
  assert.equal(next(path, [fail("e"), asked("c"), fail("d", { attempt: 1, at: 20 })]).rerun.sha, "d");
  const { culprit, before } = next(path, [fail("e"), asked("c"), fail("d", { at: 20 })]);
  assert.deepEqual([culprit.sha, before], ["d", "c"]);
});
test("a check that passes the second time blames nobody", () => {
  assert.deepEqual(next(["a", "b"], [pass("b", { attempt: 2 })]), {});
  assert.match(next(["a", "b"], [fail("b", { again: [] })]).unclear, /same way twice/);
});
test("only a real failure of our own steps counts, and it has to be the same one", () => {
  const job = (name, step, conclusion = "failure") => ({ name, conclusion, steps: [{ name: "Set up job", conclusion: "success" }, { name: step, conclusion }] });
  assert.deepEqual(same([job("places", "Run npm run check")], [job("places", "Run npm run check")]), ["places: npm run check"]);
  assert.deepEqual(same([job("tests", "Run npm test")], [job("places", "Run npm run check")]), []);
  for (const step of ["Run npm ci", "Run actions/checkout@v4"]) assert.deepEqual(same([job("tests", step)], [job("tests", step)]), []);
  for (const how of ["cancelled", "timed_out", "skipped"]) assert.deepEqual(same([job("tests", "Run npm test")], [job("tests", "Run npm test", how)]), []);
});
test("a stopped check says nothing, and one still running is waited for", () => {
  assert.deepEqual(next(["a", "b"], [{ sha: "b", attempt: 1 }]), {});
  assert.ok(next(["a", "b"], [fail("b"), { sha: "a", running: true }]).wait);
  assert.ok(next(null, [{ sha: "b", running: true }]).wait);
  assert.match(next(["a", "b"], [fail("b"), { sha: "a", asked: true, url: "u" }]).unclear, /no answer/);
  assert.equal(next(["a", "b", "c"], [fail("c"), { sha: "b", attempt: 1 }]).check, "b");
});
test("a later pass ends it, and answers that contradict each other blame nobody", () => {
  assert.deepEqual(next(["a", "b", "c"], [fail("b"), pass("c")]), {});
  assert.match(next(["a", "b"], [fail("b"), fail("a")]).unclear, /outside/);
  assert.match(next(["a", "b", "c"], [fail("c"), asked("b"), fail("b")]).unclear, /once/);
});
test("a history that can't be read takes nothing back", () => { assert.match(next(null, [fail("b")]).unclear, /history/); });

const now = Date.parse("2026-12-28T12:00:00Z"), hours = (n) => now - n * 3_600_000;
const why = (more = {}) => refuse({ parents: ["p", "h"], before: "p", number: 7, pull: { title: "Add a tower", merged_at: "2026-12-28", head: { sha: "h" } }, words: "A tower", files: ["places/us/boston/buildings/w1.json"], later: ["site/a.ts"], mine: [], ...more }, now);
test("an ordinary merge can be taken back, and anything else waits for a person", () => {
  assert.equal(why(), null);
  for (const more of [{ parents: ["h", "p"] }, { parents: ["p"] }, { number: null, pull: null }, { before: "x" }, { pull: { title: "x", merged_at: null, head: { sha: "h" } } }, { pull: { title: "x", merged_at: "2026", head: { sha: "other" } } }]) assert.match(why(more), /plain merge/);
  assert.match(why({ files: ["site/b.ts", ".github/workflows/check.yml"] }), /\.github/);
  assert.match(why({ files: [] }), /nobody can tell/);
});
test("something that takes a change back is never taken back", () => {
  for (const title of ["Take back #5", 'Revert "Add a tower"']) assert.match(why({ pull: { title, merged_at: "2026", head: { sha: "h" } } }), /itself/);
  assert.match(why({ words: "Fix\n\nThis reverts commit abc." }), /itself/);
});
test("a later change of the same file stops it", () => { assert.match(why({ later: ["places/us/boston/buildings/w1.json"] }), /later version/); });
test("one at a time, two within a day, and never the same one twice", () => {
  assert.match(why({ mine: [{ of: 5, open: true, at: hours(30) }] }), /another/);
  assert.match(why({ mine: [{ of: 5, at: hours(2) }, { of: 6, at: hours(23) }] }), /within a day/);
  assert.equal(why({ mine: [{ of: 5, at: hours(2) }, { of: 6, at: hours(25) }] }), null);
  assert.match(why({ mine: [{ of: 7, at: hours(90) }] }), /already/);
});
test("its own pull requests are known by their first line, and the comment is kind", () => {
  const [t, ...rest] = read([{ number: 9, state: "closed", created_at: "2026-12-28T10:00:00Z", pull_request: { merged_at: "2026-12-28T11:00:00Z" }, body: '<!-- take-back {"of":7,"sha":"s","why":"tests: npm test","url":"https://x"} -->\nText' }, { number: 10, state: "open", created_at: "2026-12-28T10:00:00Z", pull_request: {}, body: "Other" }]);
  assert.deepEqual([t.of, t.number, t.open, t.merged, rest.length], [7, 9, false, hours(1), 0]);
  const said = kind(t, "ann", "abc");
  for (const part of [/^<!-- take-back #9 -->/, /@ann, thank you/, /\[tests: npm test\]\(https:\/\/x\)/, /git revert abc/]) assert.match(said, part);
});

test("git finds the way between two versions, and undoes a whole merge without touching later work", async () => {
  const dir = mkdtempSync(join(tmpdir(), "take-back-"));
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const save = (file, text) => { writeFileSync(join(dir, file), text); git("add", "."); git("commit", "-q", "-m", file); return git("rev-parse", "HEAD"); }, join2 = (from) => { git("merge", "-q", "--no-ff", "-m", "Merge", from); return git("rev-parse", "HEAD"); };
  try {
    git("init", "-q", "-b", "main"); const a = save("a", "1\n");
    git("checkout", "-q", "-b", "side"); save("b", "1\n"); save("c", "1\n"); git("checkout", "-q", "main");
    const b = join2("side"), c = save("d", "1\n"), d = save("e", "1\n");
    assert.deepEqual(await pathOf(dir, [a, d]), [a, b, c, d]);
    assert.deepEqual(await changed(dir, a, b), ["b", "c"]);
    const back = await undo(dir, { sha: b, before: a, number: 7 }, d);
    assert.deepEqual([git("rev-parse", `${back}^`), git("ls-tree", "--name-only", back).split("\n")], [d, ["a", "d", "e"]]);
    git("revert", "-m", "1", "--no-edit", b); assert.equal(git("rev-parse", "HEAD^{tree}"), git("rev-parse", `${back}^{tree}`));
    assert.equal(await undo(dir, { sha: b, before: a, number: 7 }, git("rev-parse", "HEAD")), null);
    git("reset", "-q", "--hard", d);
    assert.equal(await undo(dir, { sha: b, before: a, number: 7 }, save("b", "2\n")), null);
    git("reset", "-q", "--hard", d);
    // A maintainer brings their branch up to date and pushes that: main is then the second parent.
    git("checkout", "-q", "-b", "theirs", c); save("f", "1\n"); const e = join2("main"); git("branch", "-f", "main", e); git("checkout", "-q", "main"); const f = save("g", "1\n");
    assert.deepEqual(await pathOf(dir, [d, e, f]), [d, e, f]);
    assert.equal(await pathOf(dir, [d, f]), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
