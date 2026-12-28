import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { clearWords, joinMain, mayClear, mergers, mergersOf, pullUrl, twinsNow, minutesLeft, readPull, reasonFor, broken, landed, smallOnes, still, stopped, toThank } from "../scripts/auto-merge.mjs";

const file = (path, more) => ({ path, change: "ADDED", mode: "100644", text: "{}", ...more });
const good = { draft: false, conflicts: false, labels: [], touched: undefined, review: "SUCCESS", checks: ["places", "tests", "build"].map((name) => ({ name, app: "github-actions", from: "pull_request /william-wei-zhu/opencities/actions/workflows/check.yml", result: "SUCCESS" })), files: [file("places/pl/krakow/buildings/w1.json"), file("places/pl/krakow/SOURCES.md", { change: "MODIFIED", text: "Sources" })] };
const why = (more) => reasonFor({ ...good, ...more });

test("a small change to one place goes in by itself", () => assert.equal(why({}), null));
test("code, maps, facts, models and other places wait for a person", () => {
  for (const path of ["package.json", ".github/workflows/check.yml", "places/pl/krakow/scene.json", "places/pl/krakow/facts.json", "places/pl/krakow/place.json", "places/pl/krakow/models/tower.json", "places/pl/krakow/buildings/../../../../x.json", "site/scripts/art/x.mjs"]) assert.match(why({ files: [...good.files, file(path)] }), /it changes/, path);
  assert.match(why({ files: [file("places/pl/krakow/buildings/w1.json"), file("places/pl/warsaw/buildings/w2.json")] }), /more than one place/);
});
test("links, programs, deleted and large files wait for a person", () => {
  for (const more of [{ mode: "120000" }, { mode: "100755" }, { change: "DELETED" }, { change: "RENAMED" }]) assert.match(why({ files: [file("places/pl/krakow/buildings/w1.json", more)] }), /deletes or renames/);
  assert.match(why({ files: [file("places/pl/krakow/buildings/w1.json", { text: JSON.stringify("x".repeat(2_000_001)) })] }), /large/);
  assert.match(why({ files: Array.from({ length: 41 }, (_, i) => file(`places/pl/krakow/buildings/w${i}.json`)) }), /41 files/);
  assert.match(why({ files: [] }), /0 files/);
});
test("closed maps and private details wait for a person", () => {
  const says = (data) => why({ files: [file("places/pl/krakow/buildings/w1.json", { text: JSON.stringify(data) })] });
  assert.match(says({ notes: "From https://www.google.com/maps/x" }), /closed map/);
  assert.match(says({ name: "+48 501 234 567" }), /phone number/);
  assert.match(says({ notes: "me@example.org" }), /email/);
  assert.match(says({ notes: "A private home" }), /private home/);
  assert.equal(says({ name: "Sydney Opera House", notes: "Home of the opera" }), null);
  assert.match(why({ files: [file("places/pl/krakow/buildings/w1.json", { text: "{" })] }), /can't be read/);
});
test("every check has to pass, and only GitHub's own count", () => {
  assert.match(why({ checks: [] }), /hasn't passed/);
  assert.match(why({ checks: good.checks.map((c) => (c.name === "tests" ? { ...c, result: "FAILURE" } : c)) }), /"tests"/);
  assert.match(why({ checks: good.checks.map((c) => ({ ...c, app: "somebody-else" })) }), /hasn't passed/);
  assert.match(why({ checks: good.checks.map((c) => ({ ...c, from: "push /william-wei-zhu/opencities/actions/workflows/check.yml" })) }), /hasn't passed/);
  // Another pull request can have the same version, and its pass says nothing about this one.
  for (const result of [null, "FAILURE"]) assert.match(why({ checks: [...good.checks, { ...good.checks[1], result }] }), /"tests"/);
});
test("Claude has to pass it too", () => {
  assert.match(why({ review: "FAILURE" }), /found something/);
  for (const review of [undefined, "PENDING", "ERROR"]) assert.match(why({ review }), /hasn't passed it/);
});
test("drafts, held ones and ones that a person started wait", () => {
  assert.match(why({ draft: true }), /draft/);
  assert.match(why({ labels: ["hold"] }), /hold/);
  assert.match(why({ touched: "Grimnoth" }), /Grimnoth/);
  assert.match(why({ conflicts: true }), /cleanly/);
});
test("only open ones for main go in", () => { assert.match(why({ state: "CLOSED" }), /open/); assert.match(why({ base: "other" }), /main/); });
test("everything is asked again right before the push", async () => {
  const pull = { number: 1, sha: "a" }, says = (now) => still(pull, async () => now);
  assert.equal(await says({ sha: "a", why: null }), null);
  assert.match(await says({ sha: "a", why: "Claude hasn't passed it" }), /Claude/);
  assert.match(await says({ sha: "b", why: null }), /changed/);
  assert.match(await still(pull, async () => { throw new Error("HTTP 502"); }), /502/);
});
/** What GitHub says about a pull request that changes code, cleared by ann. */
const PAGE = "# Rules\n\n## Who can merge\n\n| Who | What they merge |\n| --- | --- |\n| **Ann** (`ann`) and **Ben** (`Ben-B`) | Cities and parks. Everything else goes to **Zed** (`zed`) |\n| **Cy** (`cy`) | Buildings |\n| **Bo** (`bo`) | Everything, also their own |\n\n## Next\n\n| **Eve** (`eve`) | Everything |\n";
const people = mergersOf(PAGE), list = (...nodes) => ({ totalCount: nodes.length, nodes }), day = (n) => `2026-12-${n}T10:00:00Z`;
const cleared = ({ creator = { login: "bo", __typename: "User" }, ...more } = {}) => ({ context: "train", state: "SUCCESS", createdAt: day(20), creator, targetUrl: pullUrl(7), description: clearWords(7, creator?.login), ...more });
const pair = (...more) => list({ number: 7, state: "OPEN", headRefOid: "a" }, ...more);
const claude = (state, description, createdAt = day(19)) => ({ context: "claude-review", state, description, createdAt, creator: { login: "github-actions" } });
const checkRuns = good.checks.map((c) => ({ name: c.name, conclusion: "SUCCESS", checkSuite: { app: { slug: c.app }, workflowRun: { event: "pull_request", workflow: { resourcePath: c.from.slice(13) } } } }));
const says = async (mark, { says: answer = claude("SUCCESS", "Claude passed it"), oid = "a", trains = true, table = async () => people, checks = checkRuns, twins = pair(), ...more } = {}) => (await readPull(7, { trains, table: table ?? undefined, asks: async () => ({ pullRequest: {
  number: 7, title: "New code", state: "OPEN", isDraft: false, mergeable: "MERGEABLE", baseRefName: "main", headRefName: "x", headRefOid: "a", author: { login: "cat" }, labels: list(), comments: list(), reviews: list(), files: list({ path: "site/x.mjs", changeType: "ADDED" }),
  commits: { nodes: [{ commit: { oid, associatedPullRequests: twins, status: mark && { context: mark }, statusCheckRollup: { contexts: list(...checks, answer) } } }] }, ...more,
} }) })).why;
test("the people who may clear one are those in the table, and only its first column", () => {
  assert.deepEqual([...people], [["ann", "places"], ["ben-b", "places"], ["bo", "all"]]);
  assert.equal(mergersOf("nothing here").size, 0);
  const real = mergersOf(readFileSync(new URL("../../docs/reviewing.md", import.meta.url), "utf8"));
  assert.ok(real.size > 2); assert.deepEqual([real.get("andyszy"), real.get("william-wei-zhu"), real.get("grimnoth")], ["all", "all", "places"]);
  assert.ok([...real.values()].every((v) => v === "all" || v === "places"));
});
test("a maintainer clears one commit for a train, also when it is code", async () => {
  assert.equal(await says(cleared()), null);
  for (const mark of [null, undefined]) assert.match(await says(mark), /it changes site/);
  assert.match(await says(cleared(), { oid: "older" }), /just changed/);
});
test("only a train looks at the mark", async () => {
  assert.match(await says(cleared(), { trains: false }), /it changes site/);
  const asks = async () => ({ pullRequests: { nodes: [{ number: 1, files: list({ path: "site/x.mjs" }), commits: { nodes: [{ commit: { status: { context: { state: "SUCCESS" } } } }] } }, { number: 2, files: list({ path: "site/x.mjs" }), commits: { nodes: [{ commit: { status: null } }] } }, { number: 3, files: list({ path: "places/pl/krakow/buildings/w1.json" }) }], pageInfo: {} } });
  assert.deepEqual(await smallOnes({ trains: true, asks }), [1, 3]);
  assert.deepEqual(await smallOnes({ asks }), [3]);
});
test("a mark from somebody else, a program or oneself doesn't count", async () => {
  for (const creator of [{ login: "cat", __typename: "User" }, { login: "zed", __typename: "User" }, { login: "cy", __typename: "User" }, { login: "bo", __typename: "Bot" }, { login: "bo" }, null]) assert.match(await says(cleared({ creator })), /it changes site/);
  for (const more of [{ createdAt: null }, { createdAt: "soon" }, { context: "other" }]) assert.match(await says(cleared(more)), /it changes site/);
  const ann = { login: "ann", __typename: "User" }, place = list({ path: "places/pl/krakow/LESSONS.md", changeType: "MODIFIED" });
  assert.equal(await says(cleared({ creator: ann }), { files: place }), null);
  assert.notEqual(await says(cleared({ creator: ann }), { author: { login: "Ann" }, files: place }), null);
  assert.equal(await says(cleared(), { author: { login: "bo" } }), null);
  assert.match(await says(cleared(), { table: async () => mergersOf("") }), /it changes site/);
});
test("those who merge only cities and parks clear only files of places, all of them known", () => {
  const ok = (files, login = "ann", author = "cat") => mayClear(people, login, author, files);
  assert.ok(ok(["places/pl/krakow/buildings/w1.json", "places/pl/krakow/place.json"]));
  for (const files of [["places/pl/krakow/x.json", "site/x.mjs"], ["docs/reviewing.md"], [".github/workflows/x.yml"], ["packages/opencities/src/engine/x.ts"], ["places/pl/krakow/../../site/x.mjs"], ["places/README.md"], [], null, undefined]) assert.equal(ok(files), false, String(files));
  assert.equal(ok(["places/pl/krakow/x.json"], "ann", "ANN"), false);
  assert.equal(ok(["places/pl/krakow/x.json"], "cy"), false);
  assert.ok(ok(null, "bo", "bo") && ok(["site/x.mjs"], "BO"));
});
test("a mark counts only for the pull request that it names, and never on a commit that another open one has", async () => {
  for (const more of [{ targetUrl: pullUrl(8) }, { targetUrl: undefined }, { description: clearWords(8, "bo") }, { description: clearWords(7, "ann") }, { description: "Cleared by bo for the next merge train" }]) assert.match(await says(cleared(more)), /it changes site/);
  for (const twins of [pair({ number: 9, state: "OPEN", headRefOid: "a" }), { totalCount: 21, nodes: pair().nodes }, null]) assert.match(await says(cleared(), { twins }), /can't count/);
  for (const other of [{ number: 9, state: "CLOSED", headRefOid: "a" }, { number: 9, state: "OPEN", headRefOid: "b" }]) assert.equal(await says(cleared(), { twins: pair(other) }), null);
  const asks = (oid, twins) => async () => ({ pullRequest: { commits: { nodes: [{ commit: { oid, associatedPullRequests: twins } }] } } });
  assert.equal(await twinsNow("7", "a", asks("a", pair())), null);
  assert.match(await twinsNow("7", "a", asks("a", pair({ number: 9, state: "OPEN", headRefOid: "a" }))), /#9/);
  assert.match(await twinsNow("7", "a", asks("b", pair())), /changed/);
});
test("who may clear comes from the exact main that is named, never from what is checked out", async () => {
  const at = mkdtempSync(join(tmpdir(), "mergers-")), git = (...a) => execFileSync("git", a, { cwd: at, encoding: "utf8" }).trim();
  try {
    git("init", "-q", "-b", "main"); mkdirSync(join(at, "docs"));
    const save = (text) => { writeFileSync(join(at, "docs/reviewing.md"), text); git("add", "."); git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"); return git("rev-parse", "HEAD"); };
    const old = save(PAGE); save(PAGE.replace("(`bo`)", "(`mal`)"));
    assert.deepEqual([...(await mergers(old, at)).keys()], ["ann", "ben-b", "bo"]);
    assert.ok((await mergers("HEAD", at)).has("mal"));
    for (const none of [undefined, null, ""]) assert.equal((await mergers(none, at)).size, 0);
    assert.match(await says(cleared(), { table: null }), /it changes site/);
  } finally { rmSync(at, { recursive: true, force: true }); }
});
test("a later mark takes it back, also for a small change", async () => {
  for (const state of ["FAILURE", "ERROR", "PENDING", undefined]) for (const path of ["site/x.mjs", "places/pl/krakow/buildings/w1.json"]) assert.match(await says(cleared({ state }), { files: list({ path, changeType: "ADDED" }) }), /took it off/);
});
test("a cleared one still needs everything else", async () => {
  assert.match(await says(cleared(), { labels: list({ name: "hold" }) }), /hold/);
  assert.match(await says(cleared(), { isDraft: true }), /draft/);
  assert.match(await says(cleared(), { state: "CLOSED" }), /open/);
  assert.match(await says(cleared(), { mergeable: "CONFLICTING" }), /cleanly/);
  assert.match(await says(cleared(), { checks: checkRuns.slice(1) }), /hasn't passed/);
  assert.match(await says(cleared(), { comments: { totalCount: 101, nodes: [] } }), /too many/);
});
test("whoever speaks up after the clearing stops it", async () => {
  const comment = (login, authorAssociation, createdAt) => ({ comments: list({ author: { login }, authorAssociation, createdAt }) }), review = (login, authorAssociation, state, submittedAt) => ({ reviews: list({ author: { login }, authorAssociation, state, submittedAt }) });
  assert.match(await says(cleared(), comment("ben", "COLLABORATOR", day(21))), /ben said something/);
  for (const edited of [day(21), "soon"]) assert.match(await says(cleared(), { comments: list({ author: { login: "ben" }, authorAssociation: "MEMBER", createdAt: day(19), lastEditedAt: edited }) }), /ben said something/);
  assert.match(await says(cleared(), { reviews: list({ author: { login: "ben" }, authorAssociation: "MEMBER", state: "COMMENTED", submittedAt: day(19), lastEditedAt: day(22) }) }), /ben said something/);
  assert.match(await says(cleared(), { comments: list({ author: { login: "ben" }, authorAssociation: "MEMBER", createdAt: null, lastEditedAt: null }) }), /ben said something/);
  assert.equal(await says(cleared(), { comments: list({ author: { login: "ben" }, authorAssociation: "MEMBER", createdAt: day(19), lastEditedAt: day(19) }) }), null);
  for (const more of [comment("ben", "COLLABORATOR", day(19)), comment("cat", "NONE", day(21)), comment("github-actions", "COLLABORATOR", day(21))]) assert.equal(await says(cleared(), more), null);
  assert.match(await says(cleared(), review("dan", "NONE", "COMMENTED", day(21))), /dan said something/);
  assert.match(await says(cleared(), review("ben", "MEMBER", "CHANGES_REQUESTED", day(18))), /ben asked for changes/);
  for (const more of [review("bo", "MEMBER", "CHANGES_REQUESTED", day(18)), review("ben", "MEMBER", "COMMENTED", day(18))]) assert.equal(await says(cleared(), more), null);
});
test("clearing decides only where Claude read it all and wasn't sure before it, never a no, a failed review or none", async () => {
  const unsure = "Claude isn't sure, so a person decides";
  assert.equal(await says(cleared(), { says: claude("PENDING", unsure) }), null);
  assert.match(await says(cleared(), { says: claude("PENDING", unsure, day(21)) }), /hasn't passed it/);
  assert.match(await says(cleared(), { says: claude("PENDING", "Claude is reading it") }), /hasn't passed it/);
  for (const text of ["Claude couldn't read 2 large files, so a person decides", "Claude couldn't review it, so a person decides", "There is a newer version", unsure]) assert.match(await says(cleared(), { says: claude("ERROR", text) }), /hasn't passed it/);
  assert.match(await says(cleared(), { says: { context: "other" } }), /hasn't passed it/);
  assert.match(await says(cleared(), { says: claude("FAILURE", "Claude found something to change") }), /found something/);
});
test("two mistakes stop everything", () => {
  assert.equal(stopped([["taken-back"], [], ["merged-by-itself", "taken-back"]]), true);
  assert.equal(stopped([["taken-back"], ...Array(9).fill([]), ["taken-back"]]), false);
});
test("people are thanked once, and not for what was taken back", () => {
  const p = (number, more = {}) => ({ number, author: { login: "ann" }, mergeCommit: { oid: `c${number}` }, labels: { nodes: [{ name: "merged-by-itself" }] }, comments: { nodes: [] }, ...more }), by = (login, body) => ({ comments: { nodes: [{ author: { login }, body }] } }), link = "https://opencities.dev/contributors/ann/";
  const list = [p(1), p(2), p(3, by("will", `Yours: ${link}3`)), p(4, by("github-actions", `Yours: ${link}4`)), p(5, by("ann", `Is it ${link}5?`)), p(6, { labels: { nodes: [{ name: "taken-back" }] } }), p(7, { author: null }), p(8, { author: { login: "william-wei-zhu" } })];
  assert.deepEqual(toThank(list).map((x) => x.number), [1, 2, 5]);
});
test("a batch goes in with one push, never forces, and leaves out another commit or a conflict", async () => {
  const at = mkdtempSync(join(tmpdir(), "auto-merge-test-")), far = join(at, "far.git"), here = join(at, "here");
  const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.org", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const save = (name, text) => { writeFileSync(join(here, name), text); git(here, "add", "."); git(here, "commit", "-qm", name); return git(here, "rev-parse", "HEAD"); };
  try {
    git(at, "init", "-q", "--bare", "-b", "main", far); git(at, "init", "-q", "-b", "main", here); git(here, "remote", "add", "origin", far);
    const first = save("a", "1"); git(here, "push", "-q", "origin", "main");
    const pull = save("b", "2"); git(here, "push", "-q", "origin", `${pull}:refs/pull/1/head`);
    git(here, "checkout", "-q", "-B", "main", first); const clash = save("a", "3"); git(here, "push", "-q", "origin", `${clash}:refs/pull/2/head`);
    git(here, "checkout", "-q", "-B", "main", first); const newer = save("a", "4"); git(here, "push", "-q", "origin", "main");
    git(here, "checkout", "-q", "-B", "main", first); const third = save("c", "5"); git(here, "push", "-q", "origin", `${third}:refs/pull/3/head`);
    assert.equal(await minutesLeft(here), 0);
    const none = await joinMain(here, [{ number: 1, sha: first, title: "x" }, { number: 2, sha: clash, title: "x" }], () => null);
    assert.deepEqual([none.merged.size, none.out.get(1), none.out.get(2)], [0, "it has just changed", "it doesn't join main cleanly"]);
    assert.equal(git(far, "rev-parse", "main"), newer);
    writeFileSync(join(far, "hooks/post-receive"), "#!/bin/sh\necho push >> pushes\n", { mode: 0o755 });
    const held = await joinMain(here, [{ number: 1, sha: pull, title: "x" }], () => "Claude hasn't passed it");
    assert.deepEqual([held.merged.size, held.out.get(1)], [0, "Claude hasn't passed it"]);
    const { merged, out } = await joinMain(here, [{ number: 1, sha: pull, title: "Add b" }, { number: 2, sha: clash, title: "x" }, { number: 3, sha: third, title: "Add c" }], () => null);
    assert.deepEqual([[...merged.keys()], [...out.keys()]], [[1, 3], [2]]);
    assert.equal(git(far, "rev-parse", "main"), merged.get(3));
    assert.equal(git(far, "log", "-1", "--format=%P|%s", "main"), `${merged.get(1)} ${third}|Merge pull request #3: Add c`);
    assert.equal(git(far, "log", "-1", "--format=%P|%s", merged.get(1)), `${newer} ${pull}|Merge pull request #1: Add b`);
    assert.equal(["a", "b", "c"].map((f) => git(far, "show", `main:${f}`)).join(""), "425");
    assert.equal(readFileSync(join(far, "pushes"), "utf8"), "push\n");
    const say = (labels) => (list) => list.map((n) => ({ number: n, state: "MERGED", mergedAt: new Date().toISOString(), mergeCommit: { oid: merged.get(n) }, labels: { nodes: (labels[n] ?? []).map((name) => ({ name })) } }));
    // Main itself says which were the last, so nobody needs the label "merged-by-itself" to be counted.
    assert.equal(await broken(here, say({ 1: ["taken-back"] })), false);
    assert.match(await broken(here, say({ 1: ["taken-back"], 3: ["taken-back"] })), /^Stopped/);
    await assert.rejects(broken(here, () => [null, null]), /didn't say/);
    // Someone who merges main into a branch and pushes that swaps the parents, and a commit that only looks like a landing doesn't count.
    const both = say({ 1: ["taken-back"], 3: ["taken-back"] });
    git(here, "checkout", "-q", "-B", "main", third); git(here, "merge", "-q", "--no-edit", merged.get(3));
    git(here, "-c", "user.name=github-actions[bot]", "commit", "-q", "--allow-empty", "-m", "Merge pull request #1: again"); git(here, "push", "-q", "origin", "main");
    assert.deepEqual((await landed(here, "", { read: both })).map((p) => p.number), [3, 1]);
    assert.match(await broken(here, both), /^Stopped/);
    // GitHub's time of the merge counts, and one it hasn't recorded yet stops everything.
    const left = (now, every = 60) => minutesLeft(here, now, every, say({})), soon = await left();
    assert.ok(soon >= 59 && soon <= 60); assert.equal(await left(undefined, 0), 0);
    await assert.rejects(broken(here, (list) => say({})(list).map((p) => (p.number === 3 ? { ...p, state: "OPEN", mergeCommit: null } : p))), /hasn't recorded/);
    assert.equal(await left(Date.now() + 61 * 60_000), 0);
  } finally { rmSync(at, { recursive: true, force: true }); }
});
