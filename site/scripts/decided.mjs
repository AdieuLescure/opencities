// Takes what a maintainer copied on /dev/decisions, and clears exactly the commits they said Go to for the next merge train.
//   npm run decided -- decisions.json        only says what it would do
//   npm run decided -- decisions.json --go   clears them, one after another, with npm run finish -- NUMBER --train --at COMMIT
// It decides nothing about what may land: it asks the rules in auto-merge.mjs, and finish.mjs asks them again. docs/decision-cards.md says what it leaves to a person.
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { clean, newestCard, trustedOf } from "../src/lib/decisions.ts";
import { MARK, ask, clearWords, mayClear, mergersOf, pullUrl, ranOn, readPull, still } from "./auto-merge.mjs";
import { UNSURE } from "./claude-review.mjs";
import { REPO, handedOver, mainRemote, must, run } from "./pull-request.mjs";
import { changes, sinceRead } from "./train.mjs";

const FORMAT = "opencities-decisions/1", isSha = (v) => typeof v === "string" && /^[0-9a-f]{40}$/.test(v), MOST = 100, BYTES = 1_000_000, MINUTE = 60_000, same = (a, b) => a?.toLowerCase() === b?.toLowerCase();

/** The decisions in the copied text, and when the board was read. The board always copies them whole, so one odd entry refuses them all.
 *  Nothing under `shown` is given on, and neither is `by`: anybody can write both. */
export function decisionsIn(text, now = Date.now()) {
  const no = (why) => { throw new Error(`This isn't what the board copies: ${why}. Nothing was done.`); }, plain = (o) => o && typeof o === "object" && !Array.isArray(o);
  let all;
  try { all = JSON.parse(text); } catch { no("it isn't JSON"); }
  if (!plain(all) || all.format !== FORMAT) no(`its format isn't ${FORMAT}`);
  if (all.repo !== REPO) no(`it isn't about ${REPO}`);
  const read = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(all.read) ? Date.parse(all.read) : NaN;
  // Clocks can differ a little. A time to come would hide what somebody says until then.
  if (!(read <= now + 5 * MINUTE)) no("it doesn't say when the board was read");
  if (!Array.isArray(all.decisions) || all.decisions.length > MOST) no(`it has no list of at most ${MOST} decisions`);
  const seen = new Set();
  const decisions = all.decisions.map((d, i) => {
    const ok = plain(d) && Number.isSafeInteger(d.number) && d.number > 0 && d.id === `pr-${d.number}` && d.url === pullUrl(d.number) && isSha(d.sha) && isSha(d.head)
      && typeof d.stale === "boolean" && (d.card === null || typeof d.card === "string") && typeof d.choice === "string" && (d.note === null || typeof d.note === "string");
    if (!ok) no(`decision ${i + 1} is incomplete or odd`);
    if (seen.has(d.number)) no(`#${d.number} is in it twice`);
    seen.add(d.number);
    return { number: d.number, sha: d.sha, head: d.head, stale: d.stale, card: d.card, choice: d.choice, note: d.note };
  });
  return { read, decisions };
}

/** Why a decision isn't a plain Go to one commit, or null. */
export function notGo({ sha, head, stale, choice, note }) {
  if (note?.trim()) return "it has a note, which can change what the choice means. Read it, then do this one by hand";
  if (choice === "Not yet" || choice === "No") return `the choice is ${choice}`;
  if (choice !== "Go") return "the choice isn't a plain Go. Read it on its card, then do this one by hand";
  return stale || sha !== head ? "its card was about an older commit. It needs a new card and a new decision" : null;
}

/** What GitHub says, as if `mark` were on the commit, and without the comments that `skip` names. */
const asIf = (asks, mark, skip) => async (...question) => {
  const said = await asks(...question), pr = said.pullRequest, commit = pr?.commits?.nodes[0]?.commit;
  if (!commit) return said;
  const nodes = pr.comments?.nodes.filter((c) => !skip(c));
  return { ...said, pullRequest: { ...pr, ...(nodes && { comments: { totalCount: pr.comments.totalCount - pr.comments.nodes.length + nodes.length, nodes } }), commits: { ...pr.commits, nodes: [{ commit: { ...commit, status: { context: mark } } }] } } };
};
/** The board reads the last 30 comments too, so both see the same card. */
const ABOUT = `number state headRefOid author { login } assignees(first: 20) { nodes { login } } comments(last: 30) { nodes { body url createdAt updatedAt lastEditedAt authorAssociation author { login } editor { login } } }
  commits(last: 1) { nodes { commit { status { claude: context(name: "claude-review") { state description } train: context(name: "${MARK}") { state } } } } }`;

/** What becomes of a plain Go now: `clear` it, `read` it first, `leave` it to a person, or nothing because it is `done`. It only asks.
 *  @param {{ number: number, sha: string, card: string | null }} decision
 *  @param {{ read: number, me: string, main: string, page: string, cwd: string, joined: (number: number, sha: string) => Promise<{ mode: string, path: string }[] | null>, asks?: any, ran?: typeof ranOn, reviewed?: (number: number, sha: string) => any, since?: typeof sinceRead, quick?: boolean }} where */
export async function look({ number, sha, card: decided }, { read, me, main, page, cwd, joined, asks = ask, ran = ranOn, reviewed = (n, s) => handedOver(join(cwd, ".cache/review", String(n)), n, s, true), since = sinceRead, quick = false }) {
  const leave = (why) => ({ what: "leave", why }), again = `npm run review -- ${number} --train`, { pullRequest: pr } = await asks(`pullRequest(number: ${number}) { ${ABOUT} }`), status = pr.commits.nodes[0]?.commit.status;
  if (pr.state === "MERGED") return { what: "done", why: "it is merged already" };
  if (pr.state !== "OPEN") return leave("it isn't open");
  if (pr.headRefOid !== sha) return leave("it has a newer commit than the one you decided on");
  const changed = await joined(number, sha), people = mergersOf(page);
  if (!changed) return leave("it doesn't join main cleanly");
  if (changed.some((c) => c.path.startsWith(".github/"))) return leave("it changes .github, and trains never take that. Merge it by hand");
  /** The train's own answer about this commit. */
  const train = async (question) => {
    let cleared = false;
    const why = await still({ number, sha }, changed, async (n, files) => { const now = await readPull(n, { quick, trains: true, table: async () => people, changed: files, main, cwd, since, asks: question }); cleared = !!now.cleared; return now; });
    return { why, cleared };
  };
  const real = await train(asks);
  if (!real.why) return { what: "done", why: real.cleared ? "it is cleared already, and the next train takes it" : "it needs no clearing: the next train takes it by itself" };
  if (status?.train && status.train.state !== "SUCCESS") return leave(real.why);
  if (!mayClear(people, me, pr.author?.login, changed.map((c) => c.path))) return leave(`${me} can't clear it: see "Who can merge" in docs/reviewing.md`);
  const others = pr.assignees.nodes.map((a) => a.login);
  if (others.length && !others.some((o) => same(o, me))) return leave(`it is assigned to ${others.join(" and ")}. Ask them first`);
  // The card can have changed after the board was read, and the copied text doesn't hold what the card says has to happen first.
  const comments = pr.comments.nodes, card = newestCard(comments, trustedOf(page), number);
  if ((card?.url ?? null) !== decided || (card && !(Date.parse(card.at) <= read))) return leave("its card isn't the one you decided on any more. Look at the board again");
  if (card?.first) return leave("its card names something that has to happen first. Once that is done, clear it by hand, or change the card and decide again");
  // Where Claude isn't sure, whoever clears it says why before. That comment has a fixed start, so no other word of theirs passes for it, such as one that takes the Go back.
  const unsure = status?.claude?.state === "PENDING" && status.claude.description === UNSURE;
  const whys = unsure ? comments.filter((c) => same(c.author?.login, me) && (!c.editor || same(c.editor.login, me)) && c.body.startsWith(`Clearing ${sha}`) && /\p{L}/u.test(c.body.slice(49))) : [];
  const isWhy = (c) => whys.some((w) => same(w.author.login, c.author?.login) && w.createdAt === c.createdAt && (w.lastEditedAt ?? null) === (c.lastEditedAt ?? null));
  // Dated when the board was read: whatever anybody said after that stops it, as it does after a real clearing.
  const mark = { context: MARK, state: "SUCCESS", createdAt: new Date(read).toISOString(), creator: { __typename: "User", login: me }, targetUrl: pullUrl(number), description: clearWords(number, me, main.slice(0, 12)) };
  const { why } = await train(asIf(asks, mark, isWhy));
  if (why) return leave(`${why.replace("after it was cleared", "after the board was read")}${/label hold$/.test(why) ? ". If your Go means that it may go now, take the label off yourself, then run this again" : ""}`);
  if (unsure && !whys.length) return leave(`Claude isn't sure. Say why it may go in, in a comment of your own that starts with "Clearing ${sha}: ", then run this again`);
  const failed = await ran(number, sha);
  if (failed) return leave(failed);
  const seen = reviewed(number, sha), moved = !seen.why && await since(cwd, seen.main?.slice(0, 12), main, sha, changed);
  return seen.why || moved ? { what: "read", why: moved ? `${moved}. Read it again: ${again}` : `nobody has read this commit here yet: ${again}` } : { what: "clear", why: null };
}

async function main() {
  const stop = (m) => { console.error(m); process.exit(1); };
  const { values: { go }, positionals: [file, ...more] } = parseArgs({ allowPositionals: true, options: { go: { type: "boolean" } } });
  if (!file || more.length) stop("Name the file with what you copied on /dev/decisions: npm run decided -- decisions.json");
  if (statSync(file).size > BYTES) stop(`${file} is too large for what the board copies.`);
  const { read, decisions } = decisionsIn(readFileSync(file, "utf8"));
  const cwd = dirname(await must("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: import.meta.dirname })), git = (...a) => must("git", a, { cwd });
  const remote = await mainRemote(cwd), me = await must("gh", ["api", "user", "-q", ".login"], { cwd });
  const fetch = (...what) => git("fetch", "-q", "--no-tags", remote, `+refs/heads/main:refs/remotes/${remote}/main`, ...what), newest = () => git("rev-parse", `refs/remotes/${remote}/main`);
  console.log(`${decisions.length} decisions from the board as it was at ${new Date(read).toISOString()}. You are ${me} on GitHub, and that decides what you can clear.\n`);
  const count = { clear: 0, read: 0, leave: 0, done: 0 };
  for (const d of decisions) {
    let r = { what: "leave", why: notGo(d) };
    if (!r.why) try {
      await fetch(`refs/pull/${d.number}/head`);
      const main = await newest(), page = await git("show", `${main}:docs/reviewing.md`);
      r = await look(d, { read, me, main, page, cwd, joined: async (n, sha) => { const t = await run("git", ["merge-tree", "--write-tree", main, sha], { cwd }); return t.ok ? changes(cwd, main, t.said.split("\n")[0]) : null; } });
    } catch (e) { r.why = `GitHub or git couldn't say enough about it: ${e.message.split("\n").at(-1)}`; process.exitCode = 1; }
    // A reason can name a file, and a pull request chooses its files' names.
    const why = clean(r.why, 600);
    if (r.what === "clear" && go) {
      // Its own checks come again, right before the mark, on this commit and no other.
      const done = await run(process.execPath, ["--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "finish.mjs"), String(d.number), "--train", "--at", d.sha], { cwd });
      console.log(done.ok ? done.out : `✗ #${d.number} wasn't cleared: ${done.out}`);
      if (!done.ok) { process.exitCode = 1; continue; }
    } else console.log(r.what === "clear" ? `✓ #${d.number} would be cleared at ${d.sha}` : r.what === "read" ? `? #${d.number} has to be read first: ${why}` : r.what === "done" ? `= #${d.number} needs nothing: ${why}` : `- #${d.number} is left alone: ${why}`);
    count[r.what]++;
  }
  console.log(`\n${count.clear} ${go ? "cleared" : "would be cleared"}, ${count.read} to read first, ${count.leave} left alone, ${count.done} with nothing to do.${go ? "" : " Nothing was changed. Add --go to clear those with a ✓."}`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main().catch((e) => { console.error(e.message); process.exit(1); });
