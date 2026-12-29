import assert from "node:assert/strict";
import test from "node:test";
import { daysTo, groundOf, pulseOf, readPulls } from "../src/lib/metrics.ts";
import { filesFor, kindOf, pullOf, questionFor, readQueue, shapeQueue } from "../src/lib/queue.ts";

// Answers as GitHub gives them, cut down to what the pages read.
const live = (id) => id === "us/boston";
const run = (name, conclusion, workflow = "Check") => ({ __typename: "CheckRun", name, conclusion, checkSuite: { app: { slug: "github-actions" }, workflowRun: { workflow: { name: workflow } } } });
const claude = (state, description = null, login = "github-actions", targetUrl = "https://github.com/william-wei-zhu/opencities/pull/1#review-1") => ({ __typename: "StatusContext", context: "claude-review", state, description, targetUrl, creator: { login } });
const PASSED = [run("places", "SUCCESS"), run("tests", "SUCCESS"), run("build", "SUCCESS")];
const node = (more = {}) => ({
  number: 1, headRefOid: "a".repeat(40), title: "Add a building", isDraft: false, mergeable: "MERGEABLE", createdAt: "2026-05-01T00:00:00Z", baseRefName: "main", author: { login: "ana" },
  labels: { nodes: [] }, assignees: { nodes: [] }, reviewRequests: { nodes: [] }, reviews: { nodes: [] },
  files: { totalCount: 1, nodes: [{ path: "places/us/boston/buildings/w1.json", changeType: "MODIFIED" }] },
  ...more,
  commits: { nodes: [{ commit: { status: more.mark ? { context: more.mark } : null, statusCheckRollup: { contexts: { nodes: more.contexts ?? [...PASSED, claude("SUCCESS", null, "github-actions", `https://github.com/william-wei-zhu/opencities/pull/${more.number ?? 1}#review-1`)] } } } }] },
});
const said = (state, login = "will", authorAssociation = "OWNER") => ({ state, authorAssociation, author: { login } });
const stateOf = (more) => { const p = pullOf(node(more), live); return [p.state, p.why]; };

const kinds = (paths, total = paths.length) => kindOf(paths.map((p) => typeof p === "string" ? { path: p, changeType: "MODIFIED" } : p), total, live);
const added = (path) => ({ path, changeType: "ADDED" });
test("a pull request is a building, a place or the whole site, by its files", () => {
  assert.equal(kinds(["places/us/boston/buildings/w1.json", "places/us/boston/models/w1.json", "places/us/boston/near/w1.bin"]), "building");
  assert.equal(kinds(["places/us/portland/place.json"]), "place");
  assert.equal(kinds(["places/us/boston/scene.json"]), "place");
  assert.equal(kinds(["places/us/boston/buildings/w1.json", "places/fr/paris/buildings/w2.json"]), "place");
  assert.equal(kinds(["site/src/app/page.tsx", "places/us/boston/buildings/w1.json"]), "site");
  assert.equal(kinds(["places/us/boston/buildings/w1.json"], 120), "site", "a list GitHub cut short");
  assert.equal(kinds([]), "site");
  assert.equal(kinds(["packages/opencities/src/builder/cities/us-boston.mjs"]), "site", "code alone is no place");
});

test("the queue says which commit it is about", () => {
  assert.equal(pullOf(node(), live).head, "a".repeat(40));
  assert.match(questionFor(null, "2026-05-01T00:00:00Z"), /nodes \{ number headRefOid /);
});

test("a new place brings its own code and stays a place, as the guide asks", () => {
  // #1034, Syracuse: its builder file, a new module for Sicily with its test, its art scripts and a lesson.
  assert.equal(kinds(["places/it/syracuse/place.json", "BUILDING.md", added("packages/opencities/src/builder/cities/it-syracuse.mjs"), added("packages/opencities/src/builder/sicily.mjs"), added("packages/opencities/tests/sicily.test.mjs"), added("site/scripts/art/syracuse-apollo.mjs"), added("site/scripts/art/syracuse-maniace.json")]), "place");
  // #948, Kofu, with a test named after it; #1062, Thalassery, changing its own builder file; #982, Bellevue, adding scripts named after Seattle's temple.
  assert.equal(kinds(["places/jp/kofu/place.json", added("packages/opencities/src/builder/cities/jp-kofu.mjs"), added("packages/opencities/tests/jp-kofu.test.mjs"), added("site/scripts/art/kofu.mjs")]), "place");
  assert.equal(kinds(["places/in/thalassery/scene.json", "packages/opencities/src/builder/cities/in-thalassery.mjs"]), "place");
  assert.equal(kinds(["places/us/bellevue/place.json", added("site/scripts/art/seattle-temple.mjs"), added("site/scripts/art/seattle-temple-grounds.json")]), "place");
  // #939, Vagamon, changes ground.mjs, which every place uses; #1003 changes the engine; another city's builder file is that city's.
  assert.equal(kinds(["places/in/vagamon/place.json", added("packages/opencities/src/builder/cities/in-vagamon.mjs"), "packages/opencities/src/builder/ground.mjs"]), "site");
  assert.equal(kinds(["places/jp/osaka/place.json", "packages/opencities/src/engine/build.ts", added("site/scripts/art/osaka-lights.mjs")]), "site");
  assert.equal(kinds(["places/ar/yerba-buena/place.json", "packages/opencities/src/builder/cities/ar-san-miguel-de-tucuman.mjs"]), "site");
  assert.equal(kinds(["places/us/boise/place.json", added("site/src/app/page.tsx")]), "site", "a new file of the site is the site's");
  assert.equal(kinds(["places/us/boise/place.json", "AGENTS.md"]), "site");
});

test("each pull request waits for whoever has to act next", () => {
  assert.deepEqual(stateOf({ labels: { nodes: [{ name: "hold" }] }, isDraft: true }), ["hold", []], "hold comes first");
  assert.deepEqual(stateOf({ mark: { state: "SUCCESS", creator: { login: "andyszy" } } }), ["train", [{ k: "train", who: "andyszy" }]]);
  assert.equal(stateOf({ mark: { state: "PENDING", creator: { login: "andyszy" } } })[0], "ready", "a train mark that isn't green is no mark");
  assert.deepEqual(stateOf({ isDraft: true, mergeable: "CONFLICTING" }), ["author", [{ k: "draft" }, { k: "conflicts" }]]);
  assert.deepEqual(stateOf({ contexts: [run("places", "FAILURE"), run("tests", "SUCCESS"), run("build", "SUCCESS"), claude("SUCCESS")] }), ["author", [{ k: "check", name: "places" }]]);
  assert.deepEqual(stateOf({ contexts: [...PASSED, claude("FAILURE")] }), ["author", [{ k: "claude" }]]);
  assert.deepEqual(stateOf({ reviews: { nodes: [said("APPROVED"), said("CHANGES_REQUESTED", "andyszy", "MEMBER")] } }), ["author", [{ k: "changes", who: "andyszy" }]]);
  assert.deepEqual(stateOf({ reviews: { nodes: [said("CHANGES_REQUESTED"), said("APPROVED")] } }), ["ready", [{ k: "approved", who: "will" }]], "the latest say counts");
  assert.deepEqual(stateOf({ reviews: { nodes: [said("CHANGES_REQUESTED"), said("DISMISSED")] } }), ["reviewer", []], "a dismissed review asks nothing, but the job for small changes leaves one that a person started on to that person");
  assert.deepEqual(stateOf({ reviews: { nodes: [said("APPROVED", "ana")] }, files: { totalCount: 1, nodes: [{ path: "site/src/app/page.tsx" }] } }), ["reviewer", []], "nobody approves their own");
  assert.deepEqual(stateOf({ reviews: { nodes: [said("APPROVED", "bob", "CONTRIBUTOR")] }, files: { totalCount: 1, nodes: [{ path: "site/src/app/page.tsx" }] } }), ["reviewer", []], "only a maintainer's review counts");
  assert.deepEqual(stateOf({}), ["ready", [{ k: "small" }]], "a small change with everything passed");
  assert.equal(stateOf({ contexts: [...PASSED, claude("PENDING", "Claude isn't sure, so a person decides")] })[0], "reviewer");
  assert.equal(stateOf({ contexts: [...PASSED] })[0], "reviewer", "no word from Claude yet");
  assert.equal(stateOf({ contexts: [...PASSED, claude("SUCCESS", null, "someone")] })[0], "reviewer", "only GitHub's own job speaks for Claude");
  assert.equal(stateOf({ contexts: [run("places", "SUCCESS"), run("tests", null), run("build", "SUCCESS"), claude("SUCCESS")] })[0], "reviewer", "a check still running");
  assert.equal(stateOf({ files: { totalCount: 1, nodes: [{ path: "places/us/boston/models/w1.json" }] } })[0], "reviewer", "a model is no small change");
  assert.equal(stateOf({ files: { totalCount: 1, nodes: [{ path: "places/us/boston/buildings/w1.json", changeType: "DELETED" }] } })[0], "reviewer", "a deletion is no small change");
  assert.equal(stateOf({ files: { totalCount: 1, nodes: [{ path: "places/us/portland/buildings/w1.json", changeType: "ADDED" }] } })[0], "reviewer", "nor a building in a place that isn't on the map yet");
  assert.deepEqual(stateOf({ mark: { state: "SUCCESS", creator: { login: "andyszy" } }, contexts: [...PASSED, claude("FAILURE")] }), ["author", [{ k: "claude" }]], "a train mark doesn't hide what the author has to do");
  assert.deepEqual(stateOf({ contexts: [run("places", "SKIPPED"), run("tests", "SUCCESS"), run("build", "NEUTRAL"), claude("SUCCESS")] }), ["author", [{ k: "check", name: "places" }, { k: "check", name: "build" }]], "only a success passes");
  const error = pullOf(node({ contexts: [...PASSED, claude("ERROR", "Claude couldn't review it, so a person decides")] }), live);
  assert.deepEqual([error.state, error.claude], ["reviewer", "unsure"], "an error leaves it to a person, it isn't a no");
  assert.equal(pullOf(node({ contexts: [...PASSED, claude("FAILURE", null, "github-actions", "https://github.com/william-wei-zhu/opencities/pull/7#review-1")] }), live).claude, "none", "an answer about another pull request doesn't count");
});

test("checks, Claude and who is asked are read as they are", () => {
  const p = pullOf(node({ contexts: [...PASSED, run("tests", "FAILURE"), run("sizes", "SUCCESS", "Sizes"), run("places", "SUCCESS", "Other"), claude("PENDING")], assignees: { nodes: [{ login: "will" }] }, reviewRequests: { nodes: [{ requestedReviewer: { login: "andyszy" } }, { requestedReviewer: { login: "will" } }, { requestedReviewer: null }] } }), live);
  assert.deepEqual(p.checks, [{ name: "places", result: "pass" }, { name: "tests", result: "fail" }, { name: "build", result: "pass" }, { name: "sizes", result: "pass" }], "two runs of one job must both pass");
  assert.equal(p.claude, "reading");
  assert.deepEqual(p.assigned, ["will", "andyszy"]);
  assert.deepEqual(pullOf(node({ contexts: [] }), live).checks.map((c) => c.result), ["none", "none", "none"], "sizes is left out when it didn't run");
});

test("titles are shown without a country, as on the contributors page", () => {
  assert.equal(pullOf(node({ title: "feat: Add Portland, Maine, United States" }), live).title, "Add Portland, Maine");
  assert.equal(pullOf(node({ title: "Add Kyoto 🇯🇵 landmarks" }), live).title, "Add Kyoto landmarks", "nor a flag");
});

const page = (pulls, more = {}) => ({ repository: { pullRequests: { nodes: pulls, pageInfo: { hasNextPage: false, endCursor: null } }, ...more.repository }, ...more.top });
test("the queue is grouped by state, oldest first, with main, release and what merged", () => {
  const history = { nodes: [
    { oid: "c3", statusCheckRollup: { contexts: { nodes: [run("places", null), run("tests", null), run("build", null)] } } },
    { oid: "c2", statusCheckRollup: null },
    { oid: "c1", statusCheckRollup: { contexts: { nodes: [run("places", "SUCCESS"), run("tests", "FAILURE"), run("build", "SUCCESS")] } } },
  ] };
  const first = page([node({ number: 3, createdAt: "2026-05-03T00:00:00Z", files: { totalCount: 1, nodes: [{ path: "README.md" }] } }), node({ number: 2, createdAt: "2026-05-02T00:00:00Z" }), node({ number: 9, baseRefName: "release" })], {
    repository: { defaultBranchRef: { target: { history } }, ref: { compare: { aheadBy: 4 } } },
    top: { search: { issueCount: 140, nodes: [{ number: 7, title: "chore: Tidy", mergedAt: "2026-05-04T01:00:00Z", author: null }, { number: 8, title: "Add Turku", mergedAt: "2026-05-04T03:00:00Z", author: { login: "ana" } }, {}] } },
  });
  const q = shapeQueue([first, page([node({ number: 1, createdAt: "2026-05-04T00:00:00Z", isDraft: true }), node({ number: 4, createdAt: "2026-04-01T00:00:00Z" })])], live, "2026-05-05T00:00:00Z");
  assert.deepEqual(q.pulls.map((p) => [p.number, p.state]), [[1, "author"], [4, "ready"], [2, "ready"], [3, "reviewer"]], "a pull request to another branch isn't in the queue");
  assert.deepEqual(q.merged.map((m) => [m.number, m.title, m.author]), [[8, "Add Turku", "ana"], [7, "Tidy", null]]);
  assert.equal(q.mergedCount, 140, "the count is GitHub's, the list only the newest hundred");
  assert.deepEqual([q.main, q.running, q.behind], [{ result: "fail", sha: "c1" }, true, 4]);
  assert.deepEqual(shapeQueue([page([])], live, "x"), { at: "x", pulls: [], merged: [], mergedCount: 0, main: null, running: false, behind: null });
});

test("the queue reads every page, and refuses half of one", async () => {
  const asked = [], more = (after, end) => ({ repository: { pullRequests: { nodes: [node({ number: asked.length })], pageInfo: { hasNextPage: !end, endCursor: `c${asked.length}` } } } });
  const q = await readQueue(async (question) => { asked.push(question); return more(null, asked.length === 2); }, live, new Date("2026-05-05T00:00:00Z"));
  assert.equal(asked.length, 2);
  assert.match(asked[0], /merged:>=2026-05-04T00:00:00Z/);
  assert.match(asked[1], /after: "c1"/);
  assert.equal(q.pulls.length, 2);
  await assert.rejects(readQueue(async () => more(null, false), live), /More open pull requests/);
  // #99 has 161 files: one more question reads the rest, so a place with many files is still a place.
  const big = { totalCount: 161, nodes: Array.from({ length: 100 }, (_, i) => ({ path: `places/us/portland/buildings/w${i}.json`, changeType: "ADDED" })), pageInfo: { hasNextPage: true, endCursor: "f1" } };
  const rest = { nodes: Array.from({ length: 61 }, (_, i) => ({ path: `places/us/portland/buildings/x${i}.json`, changeType: "ADDED" })), pageInfo: { hasNextPage: false, endCursor: "f2" } };
  const questions = [];
  const paged = await readQueue(async (question) => { questions.push(question); return questions.length === 1 ? page([node({ number: 99, files: big }), node({ number: 5 })]) : { repository: { p99: { files: rest } } }; }, live);
  assert.equal(questions.length, 2);
  assert.match(questions[1], /p99: pullRequest\(number: 99\) \{ files\(first: 100, after: "f1"\)/);
  assert.doesNotMatch(questions[1], /p5:/);
  assert.equal(paged.pulls.find((p) => p.number === 99).kind, "place");
  assert.equal(filesFor([]).includes("pullRequest"), false);
  await assert.rejects(readQueue(async () => { throw new Error("GitHub answered 502"); }, live), /502/);
});

const rest = (number, created, more = {}) => ({ number, created_at: created, merged_at: null, closed_at: null, updated_at: created, user: { login: "ana", type: "User" }, labels: [], ...more });
test("the pulse counts each day, and people only once", () => {
  const now = new Date("2026-05-14T12:00:00Z"), days = daysTo(now);
  assert.deepEqual([days.length, days[0], days.at(-1)], [14, "2026-05-01", "2026-05-14"]);
  const open = [rest(10, "2026-05-14T06:00:00Z"), rest(11, "2026-05-12T00:00:00Z"), rest(12, "2026-05-09T00:00:00Z"), rest(13, "2026-03-01T00:00:00Z"), rest(14, "2026-05-14T00:00:00Z", { user: { login: "bot", type: "Bot" } })];
  const closed = [
    rest(20, "2026-05-02T00:00:00Z", { merged_at: "2026-05-02T10:00:00Z", user: { login: "Bob", type: "User" } }),
    rest(21, "2026-05-03T00:00:00Z", { merged_at: "2026-05-03T02:00:00Z", labels: [{ name: "merged-by-itself" }] }),
    rest(22, "2026-04-20T00:00:00Z", { merged_at: "2026-05-03T00:00:00Z", user: { login: "cy", type: "User" } }),
    rest(23, "2026-05-04T00:00:00Z", { closed_at: "2026-05-05T00:00:00Z" }),
    rest(24, "2026-04-01T00:00:00Z", { merged_at: "2026-04-02T00:00:00Z", user: { login: "dee", type: "User" } }),
    rest(25, "2026-05-05T00:00:00Z", { merged_at: "2026-05-05T01:00:00Z", user: { login: "dependabot[bot]", type: "Bot" } }),
  ];
  const saved = [{ number: 5, merged_at: "2026-01-01T00:00:00Z", user: { login: "ana" } }, { number: 6, merged_at: "2026-05-10T00:00:00Z", user: { login: "cy" } }];
  const p = pulseOf(open, closed, saved, [{ added: "2026-05-02" }, { added: "2026-05-02" }, { added: "2025-01-01" }, {}], now);
  assert.deepEqual([p.opened, p.merged, p.closed, p.byItself, p.open], [6, 3, 1, 1, 4], "bots count nowhere");
  assert.equal(p.hours, 10, "half merged within the middle of 2, 10 and 312 hours");
  assert.equal(p.people, 2, "Bob and cy are new, ana merged before and dee before the pulse");
  assert.deepEqual(p.ages, [1, 1, 1, 1]);
  assert.deepEqual(p.oldest, { number: 13, created: "2026-03-01T00:00:00Z" });
  const day = (d) => p.days.find((x) => x.day === d);
  assert.deepEqual(day("2026-05-02"), { day: "2026-05-02", opened: 1, merged: 1, places: 2, people: 1 });
  assert.deepEqual(day("2026-05-03"), { day: "2026-05-03", opened: 1, merged: 2, places: 0, people: 1 });
  assert.equal(pulseOf([], [], [], [], now).hours, null);
  assert.equal(pulseOf(open, closed, null, [], now).people, null, "without the saved list nobody can tell who is new");
});

test("the pulse reads closed pull requests only until the pulse began", async () => {
  const asked = [], full = (updated) => Array.from({ length: 100 }, (_, i) => rest(i, updated, { updated_at: updated }));
  const got = await readPulls(async (path) => { asked.push(path); return path.includes("state=open") ? [rest(1, "2026-05-01T00:00:00Z")] : asked.length === 2 ? full("2026-05-10T00:00:00Z") : full("2026-04-01T00:00:00Z"); }, new Date("2026-05-14T00:00:00Z"));
  assert.deepEqual(asked, ["pulls?state=open&per_page=100&page=1", "pulls?state=closed&sort=updated&direction=desc&per_page=100&page=1", "pulls?state=closed&sort=updated&direction=desc&per_page=100&page=2"]);
  assert.deepEqual([got.open.length, got.closed.length], [1, 200]);
});

test("ground that two maps share counts once", () => {
  const one = groundOf([{ center: [0, 0], reach: 1000 }]), side = 2 * Math.round(1000 * 1.05) / 1000;
  assert.ok(Math.abs(one - side * side) < 0.05, `${one}`);
  assert.ok(Math.abs(groundOf([{ center: [0, 0], reach: 1000 }, { center: [0, 0], reach: 1000 }]) - one) < 1e-9);
  const apart = groundOf([{ center: [0, 0], reach: 1000 }, { center: [1, 1], reach: 1000 }]), half = groundOf([{ center: [0, 0], reach: 1000 }, { center: [0, 1.05 / 111.32], reach: 1000 }]);
  assert.ok(Math.abs(apart - 2 * one) < 0.05);
  assert.ok(Math.abs(half - 1.5 * one) < 0.05, `${half}`);
  assert.equal(groundOf([]), 0);
});

