// The three jobs of a merge train, for .github/workflows/auto-merge.yml. The rules are in train.mjs, and docs/reviewing.md explains them.
//   node site/scripts/run-train.mjs compose          joins whatever is ready, and gives the train to the next jobs
//   node site/scripts/run-train.mjs confirm FOLDER   builds the train of TRAIN again in that folder, and refuses unless it is the same one
//   node site/scripts/run-train.mjs land [--go]      asks everything again and says what would go on main. Only --go pushes it
// Everything here runs the code on main. The files of a pull request are only read, and never run.
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { TRAIN, OWNER, ask, askAll, broken, label, readPull, smallOnes, still, thankFor } from "./auto-merge.mjs";
import { REPO, run } from "./pull-request.mjs";
import { thank } from "./thank.mjs";
import { confirm, git, historyOf, joinCars, keyOf, makeTrain, movedSince, nameOf, readTrain, spoils } from "./train.mjs";

const HERE = process.env.GITHUB_RUN_ID ? `https://github.com/${REPO}/actions/runs/${process.env.GITHUB_RUN_ID}` : "", LAND = process.env.TRAINS === "land";
/** Says it in the log and in the summary of the run. */
const say = (words) => { const line = words.replace(/\p{Cc}+/gu, " "); console.log(line); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`); };
const give = (values) => { for (const [k, v] of Object.entries(values)) if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };
const newest = async (cwd) => { await git(cwd, "fetch", "-q", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main"); return git(cwd, "rev-parse", "refs/remotes/origin/main"); };

/** What the trains of the last day did, newest first. Only runs with a train have more than five jobs, so only those are read in full, because every answer counts toward GitHub's limit. */
async function history() {
  const trains = [], runs = [], day = Date.now() - 86_400_000;
  for (let after = "null", left = 50; after && left; left--) {
    const { resource } = await askAll(`resource(url: "https://github.com/${REPO}/actions/workflows/auto-merge.yml") { ... on Workflow { runs(first: 100, after: ${after}) { nodes { createdAt updatedAt checkSuite { id checkRuns { totalCount } } } pageInfo { hasNextPage endCursor } } } }`);
    if (!resource?.runs) throw new Error("GitHub didn't say what earlier trains did.");
    const recent = resource.runs.nodes.filter((r) => Date.parse(r.createdAt) > day);
    trains.push(...recent.filter((r) => r.checkSuite?.checkRuns.totalCount > 5));
    after = recent.length === resource.runs.nodes.length && resource.runs.pageInfo.hasNextPage ? JSON.stringify(resource.runs.pageInfo.endCursor) : null;
  }
  for (let i = 0; i < trains.length; i += 50) {
    const some = trains.slice(i, i + 50), { nodes } = await askAll(`nodes(ids: ${JSON.stringify(some.map((r) => r.checkSuite.id))}) { ... on CheckSuite { checkRuns(first: 20) { nodes { name conclusion steps(first: 12) { nodes { name conclusion } } } } } }`);
    runs.push(...some.map((r, n) => ({ at: Date.parse(r.updatedAt), checks: (nodes[n]?.checkRuns.nodes ?? []).map((c) => ({ ...c, steps: c.steps?.nodes })) })));
  }
  return historyOf(runs);
}
/** The newest answer of the checks on main itself: "SUCCESS", "FAILURE" or undefined. `commits` is newest first. */
export const mainSays = (commits) => commits.flatMap((c) => c.checkSuites.nodes.filter((s) => s.workflowRun?.workflow.name === "Check" && s.workflowRun.event === "push").map((s) => s.conclusion)).find((s) => s === "SUCCESS" || s === "FAILURE");
async function mainWorks() {
  const { ref } = await ask(`ref(qualifiedName: "refs/heads/main") { target { ... on Commit { history(first: 60) { nodes { checkSuites(first: 15) { nodes { conclusion workflowRun { event workflow { name } } } } } } } } }`);
  return mainSays(ref.target.history.nodes);
}

/** Why no train may leave or land now, or null. */
async function mainStops() {
  const main = await mainWorks();
  return main === "SUCCESS" ? null : main ? "the checks on main itself fail" : "the checks on main gave no answer yet";
}

async function compose(cwd) {
  give({ cars: "" });
  const halt = await broken(cwd);
  if (halt) return say(halt);
  let ready = [];
  for (const number of await smallOnes()) {
    const p = await readPull(number);
    if (p.why) say(`- #${number} waits for a person: ${p.why}`); else ready.push(p);
  }
  if (!ready.length) return say("Nothing is ready, so no train leaves.");
  const stops = await mainStops();
  if (stops) return say(`No train leaves: ${stops}.`);
  const before = await history();
  // A train that only reports lands nothing, so the same ones would be checked again and again.
  if (!LAND) ready = ready.filter((p) => { const seen = before.find((t) => t.cars.includes(keyOf(p)))?.result === "passed"; if (seen) say(`- #${p.number} passed in its last train, and trains only report for now`); return !seen; });
  const { train, out } = await makeTrain(cwd, { base: await newest(cwd), ready: ready.map(({ number, sha, title, from }) => ({ number, sha, title, from })), history: before, at: Math.floor(Date.now() / 1000) });
  for (const [number, why] of out) say(`- #${number} stays out of this train: ${why}`);
  if (!train) return say("Nothing is left, so no train leaves.");
  say(`A train of ${train.cars.length} leaves from ${train.base.slice(0, 12)} as ${train.tip.slice(0, 12)}: ${train.cars.map((c) => `#${c.number}`).join(", ")}`);
  give({ train: JSON.stringify(train), cars: nameOf(train.cars) });
}

/** Puts a checked train on main, or only says that it would. Every rule is asked again right before the push. One that no longer holds stops all of it, because what is left was never checked without it: the next train leaves without that one.
 *  When main moved, the same pull requests join the newest one. What was checked still counts, unless something moved that could change the answer. Then the next train checks it again. In December 2026 that happened to about half of them.
 *  Gives the merge of each number, or null when nothing went in. */
export async function land(cwd, train, { go = false, why = still, stops = mainStops, tell = say } = {}) {
  const files = await confirm(cwd, train);
  let pushed = null;
  const isOn = async () => { const main = await newest(cwd); return { main, on: pushed && (await run("git", ["merge-base", "--is-ancestor", pushed, main], { cwd })).ok }; };
  const merges = async (base, tip) => { const list = (await git(cwd, "rev-list", "--first-parent", "--reverse", `${base}..${tip}`)).split("\n"); return new Map(train.cars.map((c, i) => [c.number, list[i]])); };
  // The files are read first, so that the questions right before the push take a moment.
  await Promise.all(train.cars.map((c) => why(c)));
  let base = null;
  for (let left = 3; ; left--) {
    const { main, on } = await isOn();
    // A push can work even when its answer gets lost.
    if (on) return merges(base, pushed);
    if (!left) throw new Error("Main moved three times during the push, so the next train tries again.");
    let tip = train.tip;
    if (main !== train.base) {
      const matters = spoils(await movedSince(cwd, train.base, main), files);
      if (matters) { tell(`Nothing landed: ${matters} changed on main during the checks, so it has to be checked again.`); return null; }
      const again = await joinCars(cwd, { ...train, base: main });
      if (again.out.size) { tell(`Nothing landed: main moved, and ${[...again.out].map(([n, r]) => `#${n} stays out because ${r}`).join(", ")}. The next train leaves without it.`); return null; }
      tip = again.train.tip;
      tell(`Main moved during the checks, so the train joined ${main.slice(0, 12)} as ${tip.slice(0, 12)}. Nothing that moved could change the answer, so its checks still count.`);
    }
    const halt = await stops();
    if (halt) { tell(`Nothing landed: ${halt}.`); return null; }
    const reasons = (await Promise.all(train.cars.map(async (c) => [c.number, await why(c)]))).filter(([, r]) => r);
    if (reasons.length) { tell(`Nothing landed: ${reasons.map(([n, r]) => `#${n} has to wait because ${r}`).join(", ")}. The next train leaves without it.`); return null; }
    if (!go) { tell(`This train would land now as ${tip.slice(0, 12)}: ${train.cars.map((c) => `#${c.number}`).join(", ")}. Trains only report for now, so nothing was pushed.`); return null; }
    base = main; pushed = tip;
    // Without force, GitHub refuses when main moved in the meantime.
    const r = await run("git", ["push", "-q", "origin", `${tip}:refs/heads/main`], { cwd });
    if (r.ok) return merges(base, tip);
    console.log(`The push didn't work: ${r.out.split("\n")[0]}`);
  }
}

async function finish(cwd, go) {
  const train = readTrain(process.env.TRAIN), halt = await broken(cwd);
  if (halt) return say(halt);
  const merged = await land(cwd, train, { go });
  if (!merged) return;
  say(`A train landed ${train.cars.map((c) => `#${c.number}`).join(", ")} on main with one push.`);
  const note = `${TRAIN} ${HERE}`.trim();
  // A label comes first, because it is what counts how many were taken back. What fails here, `auto-merge.mjs --thanks` does later.
  for (const { number } of train.cars) await label(number);
  for (const { number, sha } of train.cars) {
    const login = (await ask(`pullRequest(number: ${number}) { author { login } }`)).pullRequest.author?.login;
    if (login && login !== OWNER) await thankFor(number, login, merged.get(number), sha, note);
    else console.log(`#${number} ${await thank({ number: String(number), user: login ?? "", own: note, me: "github-actions", cwd })}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [what, folder] = process.argv.slice(2), cwd = process.cwd();
  if (what === "compose") await compose(cwd);
  else if (what === "confirm" && folder) { await confirm(folder, readTrain(process.env.TRAIN)); console.log("It is the same train."); }
  else if (what === "land") await finish(cwd, process.argv.includes("--go") && LAND);
  else throw new Error("Say compose, confirm FOLDER or land.");
}
