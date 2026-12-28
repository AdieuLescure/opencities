// Moves the branch `release` to the newest version of main whose checks passed, its "last known good" version. It only ever goes forward. `docs/reviewing.md` has the rules.
//   node site/scripts/release.mjs          says what it would do
//   node site/scripts/release.mjs --go     does it. Only the job in .github/workflows/release.yml runs this
// Chromium's "last known good revision" works the same way: everything lands on main, and what people get is the newest version that passed.
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { must, REPO, run } from "./pull-request.mjs";

const STUCK = 60, MARK = "<!-- release-stuck -->", TIMING = "OpenCities / butter";
const link = (sha) => `[${sha.slice(0, 9)}](https://github.com/${REPO}/commit/${sha})`;

/** What to do. `runs` are the checks of versions of main that `release` doesn't have yet, newest first, each with a `sha`, `done`, `passed`, `at` (when it landed) and `url`. Anything but a clear pass isn't one.
 *  `to` is the version to move to. `blocked` is the oldest failure after it, and `stuck` says since when nothing moved, once that is more than an hour. */
export function decide(runs, now = Date.now()) {
  const i = runs.findIndex((r) => r.done && r.passed), left = i < 0 ? runs : runs.slice(0, i), oldest = left.at(-1);
  return { to: runs[i] ?? null, blocked: left.findLast((r) => r.done && !r.passed) ?? null, stuck: i < 0 && oldest && now - oldest.at > STUCK * 60_000 ? oldest : null };
}
/** What the benchmark machine said about a version. It is only advice for now, so this never holds anything back, but it says when it would have. */
export function timing(statuses) {
  const s = statuses.find((x) => x.context === TIMING);
  if (!s) return "The timing says nothing about it yet.";
  const said = String(s.description ?? "").replace(/[^\w .,:%+-]/g, " ").slice(0, 140);
  return `The timing says ${s.state}: ${said}. ${s.state === "success" ? "It wouldn't have held this back." : s.state === "failure" ? "**It would have held this back.** For now it is only advice." : "That isn't a clear answer, so it would have waited."}`;
}
/** The newest checks of main, newest first, that count for `release`: a version has to be on main and come after what `release` has now. A pull request can't add one, because only a push to main starts these. */
export async function ahead(cwd, runs, from) {
  const out = [], seen = new Set(), on = async (a, b) => {
    const r = await run("git", ["merge-base", "--is-ancestor", a, b], { cwd });
    if (!r.ok && r.out.trim()) throw new Error(r.out.split("\n")[0]);
    return r.ok;
  };
  for (const r of runs) {
    if (seen.has(r.sha) || r.sha === from) continue;
    seen.add(r.sha);
    if (await on(r.sha, "refs/remotes/origin/main") && (!from || await on(from, r.sha))) out.push(r);
  }
  return out;
}
/** Moves it, without force. Git itself refuses to go back or sideways. */
export async function move(cwd, sha) {
  await must("git", ["push", "-q", "origin", `${sha}:refs/heads/release`], { cwd });
}
const api = async (path, ...more) => JSON.parse(await must("gh", ["api", `repos/${REPO}/${path}`, ...more]));
/** One issue while it is stuck, closed when it moves again. */
async function tell({ blocked, stuck }, from) {
  const open = (await api("issues?state=open&creator=github-actions[bot]&per_page=100")).find((i) => i.body?.startsWith(MARK));
  if (!stuck) { if (open) { await must("gh", ["issue", "close", String(open.number), "-R", REPO, "--comment", "It moves again."]); console.log(`Closed #${open.number}.`); } return; }
  if (open) return console.log(`#${open.number} already says so.`);
  const why = blocked ? `The first version whose checks failed is ${link(blocked.sha)}, from ${new Date(blocked.at).toISOString()}: [its checks](${blocked.url}). Please fix or revert it on \`main\`.` : `No checks have finished since ${link(stuck.sha)} landed at ${new Date(stuck.at).toISOString()}: [its checks](${stuck.url}).`;
  console.log(await must("gh", ["issue", "create", "-R", REPO, "--title", "The release branch is stuck", "--body", `${MARK}\n\`release\` hasn't moved for more than an hour. It stays at ${from ? link(from) : "nothing yet"}, the last version that passed.\n\n${why}\n\nIt moves again by itself when a newer version passes, and this issue closes then.`]));
}

async function main(go) {
  const cwd = process.cwd(), say = (t) => { console.log(t); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${t}\n\n`); };
  await must("git", ["fetch", "-q", "--no-tags", "--prune", "origin", "+refs/heads/main:refs/remotes/origin/main", "+refs/heads/release*:refs/remotes/origin/release*"], { cwd });
  const has = await run("git", ["rev-parse", "-q", "--verify", "refs/remotes/origin/release"], { cwd });
  if (!has.ok && has.out.trim()) throw new Error(has.out.split("\n")[0]);
  const from = has.ok ? has.said.trim() : null;
  const { workflow_runs: runs } = await api("actions/workflows/check.yml/runs?branch=main&event=push&per_page=100");
  const list = await ahead(cwd, runs.map((r) => ({ sha: r.head_sha, done: r.status === "completed", passed: r.conclusion === "success", at: Date.parse(r.created_at), url: r.html_url })), from);
  const found = decide(list), { to, blocked } = found;
  if (to) {
    say(`${go ? "Moves" : "Would move"} \`release\` from ${from ? link(from) : "nothing"} to ${link(to.sha)}. [Its checks](${to.url}) passed.`);
    say(timing(await api(`commits/${to.sha}/statuses?per_page=100`)));
    if (go) await move(cwd, to.sha);
  } else say(`\`release\` stays at ${from ? link(from) : "nothing yet"}. ${list.length ? "Nothing newer has passed yet." : "It has everything."}`);
  if (blocked) say(`${link(blocked.sha)} failed [its checks](${blocked.url}). It landed at ${new Date(blocked.at).toISOString()}.`);
  if (go) await tell(found, from);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.includes("--go"));
