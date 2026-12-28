import assert from "node:assert/strict";
import test from "node:test";
import { CLOSE, LABEL, MARK, next, placeOnly, REMIND, reminder, stale } from "../scripts/stale.mjs";

const DAY = 86_400_000, t0 = Date.parse("2026-12-01T00:00:00Z"), at = (days) => new Date(t0 + days * DAY).toISOString();
const files = [{ filename: "places/us/dallas/place.json" }, { filename: "site/scripts/art/dallas.mjs" }];
const pull = (change) => ({ files, labeled: t0, answered: t0 - DAY, ...change });

test("reminds at day 5 and closes at day 7", () => {
  assert.equal(next(pull(), t0 + REMIND * DAY - 1), "nothing");
  assert.equal(next(pull(), t0 + REMIND * DAY), "remind");
  const reminded = t0 + REMIND * DAY;
  assert.equal(next(pull({ reminded }), t0 + CLOSE * DAY - 1), "nothing");
  assert.equal(next(pull({ reminded }), t0 + CLOSE * DAY), "close");
});

test("a job that ran late still gives notice first", () => {
  const late = t0 + 20 * DAY;
  assert.equal(next(pull(), late), "remind");
  assert.equal(next(pull({ reminded: late }), late + DAY), "nothing");
  assert.equal(next(pull({ reminded: late }), late + 2 * DAY), "close");
});

test("an answer, no label or other files keep it open", () => {
  const late = t0 + 30 * DAY;
  assert.equal(next(pull({ answered: t0 + DAY, reminded: t0 + 5 * DAY }), late), "unlabel");
  assert.equal(next(pull({ labeled: 0 }), late), "nothing");
  for (const filename of ["site/src/components/walk.tsx", "packages/opencities/src/engine/view.ts"]) assert.equal(next(pull({ files: [...files, { filename }] }), late), "nothing");
  assert.equal(placeOnly([]), false);
  assert.equal(placeOnly([{ filename: "places/a.json", previous_filename: "site/a.mjs" }]), false);
});

/** A GitHub that holds one labeled pull request, and notes what is written to it. */
function fake({ comments = [], pushed = at(-1), events = [] } = {}) {
  const wrote = [];
  const get = async (path, ...more) => {
    if (more.length) { wrote.push([more[1], path]); return {}; }
    const [p] = path.split("?");
    if (p === "issues") return [{ number: 7, pull_request: {} }];
    if (p === "pulls/7") return { state: "open", user: { login: "ana" }, head: { sha: "abc" }, labels: [{ name: LABEL }] };
    if (p === "pulls/7/files") return files;
    if (p === "issues/7/timeline") return [{ event: "labeled", label: { name: LABEL }, created_at: at(0) }, ...events];
    if (p === "issues/7/comments") return comments;
    if (p === "pulls/7/comments" || p === "pulls/7/reviews") return [];
    if (p === "commits/abc") return { commit: { committer: { date: at(-1) } } };
    if (p === "commits/abc/check-suites") return { check_suites: [{ created_at: pushed }] };
    throw new Error(`unexpected ${path}`);
  };
  return { get, wrote };
}
const run = async (github, days, go = true) => { const said = []; await stale({ go, get: github.get, now: t0 + days * DAY, say: (s) => said.push(s) }); return said; };
const note = { user: { login: "github-actions[bot]" }, body: reminder({ author: "ana", labeled: t0 }, t0 + 5 * DAY), created_at: at(5) };

test("without --go it only says what it would do", async () => {
  const github = fake();
  assert.deepEqual(await run(github, 6, false), ["#7 by ana: remind"]);
  assert.deepEqual(github.wrote, []);
});

test("a push after the label counts, even of an older commit", async () => {
  assert.deepEqual(await run(fake({ pushed: at(2) }), 9, false), ["#7 by ana: unlabel"]);
  assert.deepEqual(await run(fake({ events: [{ event: "head_ref_force_pushed", created_at: at(3) }] }), 9, false), ["#7 by ana: unlabel"]);
});

test("only the job's own reminder since the label counts", async () => {
  assert.match(note.body, new RegExp(MARK));
  assert.deepEqual(await run(fake({ comments: [{ ...note, user: { login: "someone" } }] }), 9, false), ["#7 by ana: remind"]);
  assert.deepEqual(await run(fake({ comments: [{ ...note, created_at: at(-3) }] }), 9, false), ["#7 by ana: remind"]);
  assert.deepEqual(await run(fake({ comments: [note] }), 9, false), ["#7 by ana: close"]);
});

test("closing writes the close before the goodbye, and a failed read changes nothing", async () => {
  const github = fake({ comments: [note] });
  await stale({ go: true, get: github.get, say: () => {} });
  assert.deepEqual(github.wrote, [["POST", "labels"], ["PATCH", "pulls/7"], ["POST", "issues/7/comments"]]);
  const broken = fake({ comments: [note] }), get = async (path, ...more) => { if (path.startsWith("pulls/7/reviews")) throw new Error("GitHub is down"); return broken.get(path, ...more); };
  assert.equal(await stale({ go: true, get, say: () => {} }), 1);
  assert.deepEqual(broken.wrote, [["POST", "labels"]]);
});
