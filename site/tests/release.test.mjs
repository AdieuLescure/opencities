import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ahead, decide, move, timing } from "../scripts/release.mjs";

const HOUR = 3_600_000;
const r = (sha, state, ago) => ({ sha, done: state !== "wait", passed: state === "pass", at: 10 * HOUR - ago * HOUR });
const at = (...runs) => { const d = decide(runs, 10 * HOUR); return [d.to?.sha ?? null, d.blocked?.sha ?? null, d.stuck?.sha ?? null]; };

test("release goes to the newest version that passed, and says what holds it", () => {
  assert.deepEqual(at(), [null, null, null]);
  assert.deepEqual(at(r("c", "wait", 0.1), r("b", "pass", 0.3), r("a", "pass", 0.5)), ["b", null, null]);
  // A later pass goes past a failure. A failure after the pass is named, the oldest first.
  assert.deepEqual(at(r("c", "pass", 0.1), r("b", "fail", 0.3)), ["c", null, null]);
  assert.deepEqual(at(r("d", "wait", 0.1), r("c", "fail", 2), r("b", "fail", 3), r("a", "pass", 4)), ["a", "b", null]);
  // Nothing passed: it stays, and after an hour that is worth an issue, also when the checks never finish.
  assert.deepEqual(at(r("b", "wait", 0.1), r("a", "fail", 0.9)), [null, "a", null]);
  assert.deepEqual(at(r("b", "wait", 0.1), r("a", "fail", 1.1)), [null, "a", "a"]);
  assert.deepEqual(at(r("a", "wait", 2)), [null, null, "a"]);
});

test("the timing is told and holds nothing back", () => {
  assert.match(timing([]), /nothing/);
  const say = (state) => timing([{ context: "other", state: "failure" }, { context: "OpenCities / butter", state, description: "3% slower [x](http://y)" }]);
  assert.match(say("failure"), /would have held this back/); assert.match(say("success"), /wouldn't have held/); assert.match(say("pending"), /isn't a clear answer/);
  assert.doesNotMatch(say("failure"), /\]\(/);
});

test("release only ever goes forward on main", async () => {
  const dir = mkdtempSync(join(tmpdir(), "release-")), far = join(dir, "far"), here = join(dir, "here");
  const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const save = (m) => { git(here, "commit", "-q", "--allow-empty", "-m", m); return git(here, "rev-parse", "HEAD"); };
  try {
    git(dir, "init", "-q", "--bare", "-b", "main", far); git(dir, "init", "-q", "-b", "main", here); git(here, "remote", "add", "origin", far);
    const a = save("a"), b = save("b"), c = save("c"); git(here, "push", "-q", "origin", "main"); git(here, "fetch", "-q");
    git(here, "checkout", "-q", "-b", "side", a); const side = save("side");
    const runs = [c, side, b, b, a].map((sha) => ({ sha })), shas = async (from) => (await ahead(here, runs, from)).map((x) => x.sha);
    assert.deepEqual(await shas(null), [c, b, a]);
    assert.deepEqual(await shas(b), [c]);
    assert.deepEqual(await shas(side), []);
    await assert.rejects(ahead(here, [{ sha: "0".repeat(40) }], a));
    await move(here, b);
    await assert.rejects(move(here, a)); await assert.rejects(move(here, side));
    assert.equal(git(far, "rev-parse", "release"), b);
    await move(here, c);
    assert.equal(git(far, "rev-parse", "release"), c);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
