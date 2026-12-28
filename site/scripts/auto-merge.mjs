// Merges small changes to one place by itself, once GitHub's checks have passed, and thanks people right after. All that are ready go in together, at most once an hour, because every push to main builds the site, and builds cost money. Nobody looks at them afterwards. `docs/reviewing.md` has the rules.
//   node site/scripts/auto-merge.mjs          says what it would do with every open pull request
//   node site/scripts/auto-merge.mjs --go     does it. Only the job in .github/workflows/auto-merge.yml runs this
//   node site/scripts/auto-merge.mjs --thanks only adds labels and thank-yous that are missing. The job runs this once trains land everything. See run-train.mjs
// It only reads the files of a pull request and never runs any of them.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { closed } from "./buildings-lane.mjs";
import { privateIn } from "./findings.mjs";
import { must, REPO, run } from "./pull-request.mjs";
import { thank, thanked } from "./thank.mjs";

/** Files with plain data that only one place uses. A place's map, facts and detailed models aren't here: those need a person. */
export const SMALL = /^places\/([a-z]{2}\/[a-z0-9-]+)\/(?:(?:buildings|bridges|businesses)\/[a-z0-9-]+\.json|postboxes\.json|SOURCES\.md|LESSONS\.md)$/;
export const OWNER = REPO.split("/")[0], MOST = 40, EVERY = 60, BYTES = 2_000_000, CHECKS = ["places", "tests", "build"];
const HOME = /\bprivate(ly owned)? (home|house|residence)\b|\bresidence of\b|\bhome of the [\w' -]+ family\b|\blives (here|in this)\b/i;

/** The status that clears one exact commit for a merge train. `npm run finish -- 31 --train` sets it. */
export const MARK = "train";
/** What claude-review.mjs says when it read everything and wasn't sure. */
const UNSURE = "Claude isn't sure, so a person decides";
const MAINTAINER = /^(OWNER|MEMBER|COLLABORATOR)$/, same = (a, b) => a?.toLowerCase() === b?.toLowerCase();
/** What the words of "Who can merge" let a person clear: "Everything" is all of it, and "Cities and parks" only files of places. Other words give nothing, so a new kind of row clears nothing until this learns it. */
const SCOPES = [[/^Everything\b/, "all"], [/^Cities and parks\b/, "places"]];
/** The people in "Who can merge" in docs/reviewing.md, in small letters, and what they may clear. A page that can't be read names nobody. */
export function mergersOf(page) {
  const people = new Map(), part = page.split(/^## /m).find((p) => /^Who can merge\s*\n/.test(p)) ?? "";
  for (const [, who, what] of part.matchAll(/^\| (\*\*.+?) \| (.+) \|$/gm)) { const scope = SCOPES.find(([words]) => words.test(what))?.[1]; if (scope) for (const [, login] of who.matchAll(/\(`([a-z\d-]+)`\)/gi)) people.set(login.toLowerCase(), scope); }
  return people;
}
/** Those people as main says at the commit `main`, which has to be the exact one that a train goes onto. Without one it names nobody. */
export async function mergers(main, cwd) { const page = main && await run("git", ["show", `${main}:docs/reviewing.md`], { cwd }); return mergersOf(page?.ok ? page.said : ""); }
/** Whether this person may clear a pull request of that author that changes these `files`. Only those who may merge everything may clear their own, or anything outside a place. Files that aren't all known count as outside. */
export const mayClear = (people, login, author, files) => {
  const scope = people.get(login?.toLowerCase());
  return scope === "all" || (scope === "places" && !same(login, author) && Array.isArray(files) && files.length > 0 && files.every((f) => /^places\/[a-z]{2}\/[a-z0-9-]+\/./.test(f) && !f.split("/").some((part) => part === ".." || part === ".")));
};
/** Where a mark points and what it says. Both name the pull request, so a mark for one never counts for another with the same commit. */
export const pullUrl = (number) => `https://github.com/${REPO}/pull/${number}`;
export const clearWords = (number, login) => `#${number} cleared by ${login} for the next merge train`;
/** Who cleared pull request `number` and when, or null. GitHub gives only the newest mark of a commit, so a later one takes an earlier one back. Whatever is missing or odd doesn't count. */
export function clearedBy(mark, { number, author, files }, people) {
  const at = Date.parse(mark?.createdAt), by = mark?.creator;
  return mark?.context === MARK && mark.state === "SUCCESS" && by?.__typename === "User" && mark.targetUrl === pullUrl(number) && mark.description === clearWords(number, by.login) && mayClear(people, by.login, author, files) && Number.isFinite(at) ? { login: by.login, at } : null;
}
const TWINS = "associatedPullRequests(first: 20) { totalCount nodes { number state headRefOid } }";
/** Why a mark can't count when other open pull requests have the same commit, or null. `twins` is what GitHub says about the commit's pull requests. */
export function twinsOf(twins, number, sha) {
  if (!twins?.nodes || twins.nodes.length !== twins.totalCount) return "GitHub didn't say which pull requests have this commit";
  const other = twins.nodes.find((p) => p.number !== number && p.state === "OPEN" && p.headRefOid === sha);
  return other ? `#${other.number} has the same commit` : null;
}
/** Who spoke up or changed their words after it was cleared, or asked for changes that still stand. Whoever cleared it can overrule only their own. */
export function objection({ author, comments, reviews }, cleared) {
  const after = (t) => !(Date.parse(t) < cleared.at), later = (at, edited) => after(at) || (edited != null && after(edited)), name = (x) => x.author?.login ?? "somebody", last = new Map();
  const word = comments.find((c) => MAINTAINER.test(c.authorAssociation) && name(c) !== "github-actions" && later(c.createdAt, c.lastEditedAt)) ?? reviews.find((r) => (MAINTAINER.test(r.authorAssociation) || !same(name(r), author)) && later(r.submittedAt, r.lastEditedAt));
  if (word) return `${name(word)} said something after it was cleared`;
  for (const r of reviews) if (MAINTAINER.test(r.authorAssociation) && /^(APPROVED|CHANGES_REQUESTED|DISMISSED)$/.test(r.state)) last.set(name(r), r.state);
  const no = [...last].find(([who, state]) => state === "CHANGES_REQUESTED" && !same(who, cleared.login));
  return no ? `${no[0]} asked for changes` : null;
}

/** Why a person has to look at this pull request first, or null when it can go in by itself. `files` have a path, change, mode and text.
 *  A person who `cleared` it for a train has looked at its files, so the limits for small changes don't count then. Everything else does. */
export function reasonFor({ state = "OPEN", base = "main", draft, conflicts, labels, touched, checks, review, answer, cleared, files }) {
  if (state !== "OPEN") return "it isn't open";
  if (base !== "main") return "it isn't meant for main";
  if (draft) return "it is a draft";
  if (labels.includes("hold")) return "it has the label hold";
  if (touched) return `${touched} has started on it`;
  const no = cleared ? null : notSmall(files);
  if (no) return no;
  if (conflicts) return "it doesn't join main cleanly";
  // Two pull requests can have the same version. GitHub then shows the checks of both, so each one has to pass.
  const missing = CHECKS.find((name) => { const all = checks.filter((c) => c.name === name && c.app === "github-actions" && c.from === FROM); return !all.length || all.some((c) => c.result !== "SUCCESS"); });
  if (missing) return `the check "${missing}" hasn't passed`;
  // Whoever cleared it can decide where Claude read it all and wasn't sure, but only after that answer. A no, a review that failed or one that is missing always stops it.
  if (review === "SUCCESS" || (cleared && review === "PENDING" && answer?.text === UNSURE && Date.parse(answer.at) < cleared.at)) return null;
  return review === "FAILURE" ? "Claude found something to change" : "Claude hasn't passed it";
}
/** Why these files are more than a small change to one place, or null. */
function notSmall(files) {
  if (!files.length || files.length > MOST) return `it changes ${files.length} files`;
  const other = files.find((f) => !SMALL.test(f.path));
  if (other) return `it changes ${other.path}`;
  if (new Set(files.map((f) => SMALL.exec(f.path)[1])).size > 1) return "it changes more than one place";
  if (files.some((f) => !["ADDED", "MODIFIED"].includes(f.change) || f.mode !== "100644")) return "it deletes or renames a file, or adds a link or a program";
  if (files.reduce((n, f) => n + Buffer.byteLength(f.text), 0) > BYTES) return "its files are large";
  for (const f of files) {
    const link = closed(f.text)[0];
    if (link) return `it links to a closed map or site: ${link}`;
    if (HOME.test(f.text)) return `${f.path} may be about a private home`;
    if (!f.path.endsWith(".json")) continue;
    let data;
    try { data = JSON.parse(f.text); } catch { return `${f.path} can't be read`; }
    if (privateIn(data).length) return `${f.path} may have a phone number or an email address`;
  }
  return null;
}
/** Two of the last ten taken back means that something is wrong with the rules, so everything waits for a person. */
export const stopped = (labels) => labels.slice(0, 10).filter((l) => l.includes("taken-back")).length >= 2;

const names = (list) => (list?.nodes ?? []).map((l) => l.name);
/** Where the checks of a pull request come from. Another workflow could have jobs of the same names. */
const FROM = `pull_request /${REPO}/actions/workflows/check.yml`;
const FIELDS = `number title state isDraft mergeable baseRefName headRefName headRefOid headRepositoryOwner { login } author { login } labels(first: 100) { totalCount nodes { name } }
  comments(last: 100) { totalCount nodes { author { login } authorAssociation createdAt lastEditedAt } } reviews(last: 100) { totalCount nodes { author { login } authorAssociation state submittedAt lastEditedAt } }
  files(first: 60) { totalCount nodes { path changeType } }
  commits(last: 1) { nodes { commit { oid ${TWINS} status { context(name: "${MARK}") { context state description targetUrl createdAt creator { login __typename } } } statusCheckRollup { contexts(first: 100) { totalCount nodes { ... on CheckRun { name conclusion checkSuite { app { slug } workflowRun { event workflow { resourcePath } } } } ... on StatusContext { context state description createdAt creator { login } } } } } } } }`;
/** Asks GitHub, up to three times, because a big question sometimes fails for a moment. */
export async function ask(inside) {
  const [owner, name] = REPO.split("/");
  return (await askAll(`repository(owner: "${owner}", name: "${name}") { ${inside} }`)).repository;
}
export async function askAll(question) {
  for (let left = 2; ; left--) {
    const r = await run("gh", ["api", "graphql", "-f", `query={ ${question} }`]);
    if (r.ok) { const { data, errors } = JSON.parse(r.said); if (data && !errors) return data; }
    if (!left) throw new Error(`GitHub didn't answer: ${r.out.split("\n").at(-1)}`);
    await new Promise((done) => setTimeout(done, 10_000));
  }
}

/** Reads them in a folder of its own. A short download into the repository would leave its history cut off there. */
const known = new Map();
/** One version never changes, so its files are read once. Asking again is then quick, and nothing can change while they load. */
async function readFiles(pr) {
  const key = `${pr.number}@${pr.headRefOid}`, files = known.get(key) ?? await loadFiles(pr);
  if (files.length) known.set(key, files);
  return files;
}
async function loadFiles(pr) {
  const cwd = mkdtempSync(join(tmpdir(), "auto-merge-"));
  try {
    await must("git", ["init", "-q"], { cwd });
    await must("git", ["fetch", "-q", "--depth=1", "--filter=blob:none", `https://github.com/${REPO}.git`, `refs/pull/${pr.number}/head`], { cwd });
    if (await must("git", ["rev-parse", "FETCH_HEAD"], { cwd }) !== pr.headRefOid) return [];
    await must("git", ["remote", "add", "origin", `https://github.com/${REPO}.git`], { cwd });
    await must("git", ["config", "remote.origin.promisor", "true"], { cwd });
    const list = pr.files.nodes, said = await must("git", ["ls-tree", "-r", "-z", pr.headRefOid, "--", ...list.map((f) => f.path)], { cwd });
    const modes = new Map(said.split("\0").filter(Boolean).map((l) => { const [head, path] = l.split("\t"); return [path, head.split(" ")[0]]; }));
    const files = [];
    for (const f of list) files.push({ path: f.path, change: f.changeType, mode: modes.get(f.path) ?? "", text: modes.has(f.path) ? await must("git", ["show", `${pr.headRefOid}:${f.path}`], { cwd }) : "" });
    return files;
  } finally { rmSync(cwd, { recursive: true, force: true }); }
}

/** The open pull requests that change only small files, oldest first. Most need a person because of their files, so GitHub isn't asked anything more about those. For `trains`, also those with a mark, whoever set it. `readPull` decides whether it counts. */
export async function smallOnes({ trains = false, asks = ask } = {}) {
  const open = [];
  for (let after = "null"; after;) {
    const { pullRequests: p } = await asks(`pullRequests(first: 50, after: ${after}, states: OPEN, orderBy: { field: CREATED_AT, direction: ASC }) { nodes { number files(first: 60) { totalCount nodes { path } }${trains ? ` commits(last: 1) { nodes { commit { status { context(name: "${MARK}") { state } } } } }` : ""} } pageInfo { hasNextPage endCursor } }`);
    open.push(...p.nodes);
    after = p.pageInfo.hasNextPage ? JSON.stringify(p.pageInfo.endCursor) : null;
  }
  return open.filter((p) => (trains && p.commits?.nodes[0]?.commit?.status?.context?.state === "SUCCESS") || (p.files?.totalCount && p.files.totalCount <= MOST && p.files.nodes.every((f) => SMALL.test(f.path)))).map((p) => p.number);
}
/** Everything about one pull request as it is now. `why` is the reason that a person has to look first, or null. Only `trains` look at the mark, so nothing else ever merges a pull request because of it. `table` gives the people in "Who can merge" on the main that a train goes onto. Without it nobody has cleared anything. */
export async function readPull(number, { trains = false, table = async () => new Map(), asks = ask } = {}) {
  const { pullRequest: pr } = await asks(`pullRequest(number: ${number}) { ${FIELDS} }`), login = pr.author?.login, commit = pr.commits.nodes[0]?.commit, list = pr.files?.nodes ?? [];
  const plain = (s) => s.replace(/\p{Cc}+/gu, " ").trim(), found = { number: pr.number, sha: pr.headRefOid, title: plain(pr.title), login, from: plain(`${pr.headRepositoryOwner?.login ?? login}/${pr.headRefName}`) };
  if (!login) return { ...found, why: "its author is gone" };
  if (commit?.oid !== pr.headRefOid) return { ...found, why: "it has just changed" };
  // What isn't shown could be the label hold, or a person who said no.
  if ([pr.labels, pr.comments, pr.reviews, commit.statusCheckRollup?.contexts].some((l) => l && l.nodes.length !== l.totalCount) || !pr.labels) return { ...found, why: "it has too many labels, comments, reviews or checks to read" };
  const said = commit.statusCheckRollup?.contexts.nodes ?? [], claude = said.find((c) => c.context === "claude-review" && c.creator?.login === "github-actions"), mark = trains ? commit.status?.context : null;
  if (mark && mark.state !== "SUCCESS") return { ...found, why: `${mark.creator?.login ?? "somebody"} took it off the train` };
  const twins = mark && twinsOf(commit.associatedPullRequests, pr.number, pr.headRefOid);
  if (twins) return { ...found, why: `${twins}, so the mark can't count` };
  const cleared = mark && clearedBy(mark, { number: pr.number, author: login, files: list.length === pr.files?.totalCount ? list.map((f) => f.path) : null }, await table());
  const judge = (more) => reasonFor({
    state: pr.state, base: pr.baseRefName, draft: pr.isDraft, conflicts: pr.mergeable === "CONFLICTING", labels: names(pr.labels), cleared,
    checks: said.filter((c) => c.name).map((c) => ({ name: c.name, result: c.conclusion, app: c.checkSuite?.app?.slug, from: `${c.checkSuite?.workflowRun?.event} ${c.checkSuite?.workflowRun?.workflow.resourcePath}` })),
    // Only GitHub's own job may say so. See claude-review.mjs.
    review: claude?.state, answer: claude && { text: claude.description, at: claude.createdAt }, ...more,
  });
  if (cleared) return { ...found, why: objection({ author: login, comments: pr.comments.nodes, reviews: pr.reviews.nodes }, cleared) ?? judge({ files: [] }) };
  const other = list.find((f) => !SMALL.test(f.path));
  if (!list.length || list.length !== pr.files.totalCount || other) return { ...found, why: `it changes ${other?.path ?? `${pr.files?.totalCount ?? 0} files`}` };
  if (!(await run("git", ["cat-file", "-e", `HEAD:places/${SMALL.exec(list[0].path)[1]}/place.json`])).ok) return { ...found, why: "its place isn't on the map yet" };
  const helper = pr.comments.nodes.find((c) => MAINTAINER.test(c.authorAssociation) && c.author?.login !== login && c.author?.login !== "github-actions") ?? pr.reviews.nodes.find((r) => r.author?.login !== login);
  return { ...found, why: judge({ touched: helper && (helper.author?.login ?? "somebody"), files: await readFiles(pr) }) };
}
/** Asks again right before a push, because a review, a comment or a label can come in at any moment. No answer counts as a reason too. */
export async function still({ number, sha }, read = readPull) {
  try { const now = await read(number); return now.sha === sha ? now.why : "it has just changed"; } catch (e) { return `GitHub couldn't say whether it still may: ${e.message.split("\n").at(-1)}`; }
}

/** The same for a train, which also takes what a maintainer cleared. `table` reads "Who can merge" from the main that the train goes onto. */
/** The same question as `twinsOf` about the newest commit of pull request `number`, which has to be `sha`, asked of GitHub now. */
export async function twinsNow(number, sha, asks = ask) {
  const commit = (await asks(`pullRequest(number: ${number}) { commits(last: 1) { nodes { commit { oid ${TWINS} } } } }`)).pullRequest?.commits.nodes[0]?.commit;
  return commit?.oid !== sha ? "it has just changed" : twinsOf(commit.associatedPullRequests, Number(number), sha);
}
export const forTrain = (number, table) => readPull(number, { trains: true, table });

/** Pushes only if main is still at `base`. Git alone would also go on when main moved to a version that is already inside what goes up, and then nobody would have asked about that main. It never forces: a hook compares what GitHub says main is, and GitHub refuses when it moves after that. */
export async function push(cwd, base, tip) {
  const hooks = mkdtempSync(join(tmpdir(), "train-push-"));
  try {
    writeFileSync(join(hooks, "pre-push"), `#!/bin/sh\nread -r _ _ _ now && [ "$now" = ${base} ] || { echo "main isn't at ${base.slice(0, 12)} now"; exit 1; }\n`, { mode: 0o755 });
    return await run("git", ["-c", `core.hooksPath=${hooks}`, "push", "-q", "origin", `${tip}:refs/heads/main`], { cwd });
  } finally { rmSync(hooks, { recursive: true, force: true }); }
}

/** Merges exactly the commits that were read, and pushes them all at once, so that they make one build. GitHub then closes the pull requests as merged by itself. Never forces: when main moved meanwhile, it joins them again. Gives the merge of each number, and the reason for each that stayed out. */
export async function joinMain(cwd, pulls, why = still) {
  const git = (...a) => must("git", a, { cwd }), out = new Map();
  let good = [];
  for (const p of pulls) {
    try {
      await git("fetch", "-q", "origin", `refs/pull/${p.number}/head`);
      if (await git("rev-parse", "FETCH_HEAD") === p.sha) good.push(p); else out.set(p.number, "it has just changed");
    } catch (e) { out.set(p.number, e.message.split("\n").at(-1)); }
  }
  for (let left = 2; ; left--) {
    await git("fetch", "-q", "origin", "main");
    const main = await git("rev-parse", "FETCH_HEAD");
    for (const [i, reason] of (await Promise.all(good.map((p) => why(p)))).entries()) if (reason) out.set(good[i].number, reason);
    good = good.filter((p) => !out.has(p.number));
    const merged = new Map(), clash = new Map();
    let tip = main;
    for (const { number, sha, title } of good) {
      const joined = await run("git", ["merge-tree", "--write-tree", tip, sha], { cwd });
      if (!joined.ok) { clash.set(number, /CONFLICT/.test(joined.out) ? "it doesn't join main cleanly" : joined.out.split("\n").at(-1)); continue; }
      tip = await git("-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com", "commit-tree", joined.said.split("\n")[0], "-p", tip, "-p", sha, "-m", `Merge pull request #${number}: ${title}`);
      merged.set(number, tip);
    }
    const pushed = merged.size ? await push(cwd, main, tip) : { ok: true };
    if (pushed.ok) return { merged, out: new Map([...out, ...clash]) };
    if (!left) throw new Error(pushed.out.split("\n")[0]);
  }
}
/** How many minutes the next batch still has to wait since the last one landed. A train is joined long before it lands, so GitHub's time of the merge counts, not the commit's. */
export async function minutesLeft(cwd, now = Date.now(), every = EVERY, read = about) {
  if (!every) return 0;
  const last = Math.max(0, ...(await landed(cwd, "mergedAt", { read })).map((p) => Date.parse(p.mergedAt)));
  return Math.min(every, Math.max(0, Math.ceil(every - (now - last) / 60_000)));
}

/** Which merged ones nobody has thanked for yet, without those that were taken back and the owner's own. */
export const toThank = (merged) => merged.filter((p) => p.author && p.author.login !== OWNER && p.mergeCommit && !names(p.labels).includes("taken-back") && !thanked(p.comments.nodes, p.author.login, p.number, ""));
export const TRAIN = "A merge train checked it together with everything else that was ready, and landed it.";
/** Right after the merge, before the change is live. When it fails, a later round does it. */
export async function thankFor(number, user, commit, head, note) {
  try {
    // A train names the branch in its merges, so a later round knows it too.
    note ??= (await must("git", ["log", "-1", "--format=%an %s", commit])).startsWith(`github-actions[bot] Merge pull request #${number} from `) ? TRAIN : undefined;
    console.log(`#${number} ${await thank({ number: String(number), user, commit, head, cwd: process.cwd(), me: "github-actions", soon: true, note })}`);
  } catch (e) { console.log(`✗ #${number} not thanked yet: ${e.message.split("\n").at(-1)}`); process.exitCode = 1; }
}
export async function label(number) {
  for (let left = 2; ; left--) {
    const r = await run("gh", ["pr", "edit", String(number), "-R", REPO, "--add-label", "merged-by-itself"]);
    if (r.ok) return;
    if (!left) { console.log(`✗ #${number} has no label: ${r.out.split("\n").at(-1)}`); process.exitCode = 1; return; }
    await new Promise((done) => setTimeout(done, 5000));
  }
}
/** What GitHub says about these numbers. */
const about = async (numbers, what) => (numbers.length ? Object.values(await ask(numbers.map((n) => `p${n}: pullRequest(number: ${n}) { number state ${what} }`).join(" "))) : []);
/** The last pull requests that this job put on main, newest first, with what GitHub says about them. With `trains`, only those that came by train, which name their branch.
 *  It reads all of main's history, not only first parents, because a maintainer who merges main into a branch and pushes that swaps them. A commit inside a pull request could look the same, so each counts only when GitHub names it as that pull request's merge. */
export async function landed(cwd, what, { trains = false, read = about } = {}) {
  await must("git", ["fetch", "-q", "origin", "main"], { cwd });
  const lines = (await must("git", ["log", "-n", "100", "--fixed-strings", "--author=github-actions[bot]", "--grep=Merge pull request #", "--format=%H %ct %s", "FETCH_HEAD"], { cwd })).split("\n").filter(Boolean);
  const all = lines.flatMap((l) => { const m = /^(\w+) (\d+) Merge pull request #(\d+)\b( from )?/.exec(l); return m && (m[4] || !trains) ? [{ sha: m[1], at: Number(m[2]), number: Number(m[3]) }] : []; });
  const numbers = [...new Set(all.map((m) => m.number))], found = await read(numbers, `mergeCommit { oid } ${what}`);
  if (found.length !== numbers.length || found.some((p) => !p)) throw new Error("GitHub didn't say what landed by itself.");
  // Right after a push GitHub may not have closed them all yet. Leaving one out could hide that it was taken back.
  if (found.some((p) => (p.state !== "MERGED" || !p.mergeCommit) && all.some((m) => m.number === p.number && Math.abs(Date.now() / 1000 - m.at) < 3600))) throw new Error("GitHub hasn't recorded the last landing yet.");
  const real = all.flatMap((m) => found.filter((p) => p.number === m.number && p.state === "MERGED" && p.mergeCommit?.oid === m.sha));
  if (lines.length === 100 && !trains && real.length < 10) throw new Error("Too many commits on main only look like merges of this job.");
  return real;
}
/** A job can stop between the push and the label. Without it nobody is thanked. */
const unlabeled = async (cwd) => (await landed(cwd, "labels(first: 100) { nodes { name } }")).filter((p) => !names(p.labels).includes("merged-by-itself"));
/** The owner gets no thank-you, only the line that says how it landed. */
async function noteRest(cwd) {
  for (const p of await landed(cwd, "author { login } comments(last: 50) { nodes { body } }", { trains: true })) if (p.author?.login === OWNER && !p.comments.nodes.some((c) => c.body.includes(TRAIN))) console.log(`#${p.number} ${await thank({ number: String(p.number), user: OWNER, own: TRAIN, me: "github-actions", cwd })}`);
}
/** Everybody whom an earlier round didn't thank. `now` are the ones that this round has just merged and thanked, because GitHub may not show those comments yet. */
async function thankRest(go, now) {
  const { merged } = await ask(`merged: pullRequests(first: 100, states: MERGED, labels: ["merged-by-itself"], orderBy: { field: UPDATED_AT, direction: DESC }) { nodes { number headRefOid mergeCommit { oid } author { login } labels(first: 20) { nodes { name } } comments(last: 50) { nodes { body author { login } } } } }`);
  await must("git", ["fetch", "-q", "origin", "main"]);
  for (const { number, headRefOid, mergeCommit, author } of toThank(merged.nodes).filter((p) => !now.has(p.number))) {
    if (go) await thankFor(number, author.login, mergeCommit.oid, headRefOid); else console.log(`✓ would thank ${author.login} for #${number}`);
  }
}

/** Whether people took back so many of the last ten that a person has to look at the rules. Main and GitHub together say which ten, so a missing label or an old pull request that somebody just changed can't hide one. */
export async function broken(cwd = process.cwd(), read = about) {
  const last = (await landed(cwd, "labels(first: 100) { nodes { name } }", { read })).slice(0, 10);
  return stopped(last.map((p) => names(p.labels))) && "Stopped: two of the last ten were taken back. A person has to look at the rules first.";
}

async function main(go, now) {
  const halt = await broken();
  if (halt) return console.log(halt);
  const wait = await minutesLeft(process.cwd());
  if (wait && go) return console.log(`The next batch goes in ${wait} minutes from now at the earliest.`);
  const ready = [];
  for (const number of await smallOnes()) {
    const p = await readPull(number);
    if (p.why) console.log(`- #${number} waits for a person: ${p.why}`); else if (go) ready.push(p); else console.log(`✓ #${number} would go in by itself`);
  }
  if (!ready.length) return;
  // GitHub often doesn't know yet whether they join main cleanly, because main changes all the time. Joining them here tells.
  const { merged: joined, out } = await joinMain(process.cwd(), ready);
  for (const [number, why] of out) console.log(`- #${number} stays out of this batch: ${why}`);
  for (const { number, sha, login } of ready.filter((p) => joined.has(p.number))) {
    console.log(`✓ #${number} merged`);
    now.add(number);
    await label(number);
    if (login !== OWNER) await thankFor(number, login, joined.get(number), sha);
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const go = process.argv.includes("--go"), now = new Set();
  if (process.argv.includes("--thanks")) { for (const { number } of await unlabeled(process.cwd())) await label(number); await noteRest(process.cwd()); await thankRest(true, now); }
  else try { await main(go, now); } finally { await thankRest(go, now); }
}
