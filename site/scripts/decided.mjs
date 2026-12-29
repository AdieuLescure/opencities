// Takes what a maintainer copied on /dev/decisions, and clears exactly the commits they said Go to for the next merge train.
//   npm run decided -- decisions.json        only says what it would do
//   npm run decided -- decisions.json --go   clears them, one after another: it comments whose Go it was, looks again, and runs npm run finish -- NUMBER --train --at COMMIT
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

/** What GitHub says, as if `mark` were on the commit, and without the comments that `skip` names. A mark that somebody took back stays as it is. */
const asIf = (asks, mark, skip) => async (...question) => {
  const said = await asks(...question), pr = said.pullRequest, commit = pr?.commits?.nodes[0]?.commit;
  if (!commit || (commit.status?.context && commit.status.context.state !== "SUCCESS")) return said;
  const nodes = pr.comments?.nodes.filter((c) => !skip(c));
  return { ...said, pullRequest: { ...pr, ...(nodes && { comments: { totalCount: pr.comments.totalCount - pr.comments.nodes.length + nodes.length, nodes } }), commits: { ...pr.commits, nodes: [{ commit: { ...commit, status: { context: mark } } }] } } };
};
/** The board reads the last 30 comments too, so both see the same card. */
const ABOUT = `number state headRefOid author { login } assignees(first: 20) { nodes { login } } comments(last: 30) { nodes { body url createdAt updatedAt lastEditedAt authorAssociation author { login } editor { login } } }
  commits(last: 1) { nodes { commit { status { claude: context(name: "claude-review") { state description } } } } }`;

/** The comment that says on the pull request whose Go it was, before the mark, as the `land` skill asks. Everything in it was checked right before. */
export const wordsOf = ({ number, sha }, { me, read, unsure }) => `${me} said Go to commit ${sha} on the decision board, /dev/decisions, as it was at ${new Date(read).toISOString()}. So this commit is being cleared for the next merge train.

- It is the newest commit, it joins \`main\` without conflicts, and it isn't on hold
- The change was read, joined with \`main\`, after \`npm run review -- ${number} --train\`
- The checks \`places\`, \`tests\` and \`build\` ran on it and passed
- ${unsure ? `Claude read it all and wasn't sure. ${me} says in a comment here why it may go in` : "Claude's review passed"}
- No maintainer wrote anything else since the board was read

Posted by \`npm run decided\`, with the login of ${me}. A new commit or another comment from a maintainer stops it, and so does \`npm run finish -- ${number} --not\`.`;

/** What becomes of a plain Go now: `clear` it, `read` it first, `leave` it to a person, or nothing because it is `done`. It only asks. `said` is for after our own comment, which then has to be there, and `marked` for after the mark, which then has to count.
 *  @param {{ number: number, sha: string, card: string | null }} decision
 *  @param {{ read: number, me: string, main: string, page: string, cwd: string, joined: (number: number, sha: string) => Promise<{ mode: string, path: string }[] | null>, asks?: any, ran?: typeof ranOn, reviewed?: (number: number, sha: string) => any, since?: typeof sinceRead, quick?: boolean, said?: boolean, marked?: boolean }} where
 *  @returns {Promise<{ what: string, why: string | null, head: string, say?: string, said?: boolean }>} */
export async function look({ number, sha, card: decided }, { read, me, main, page, cwd, joined, asks = ask, ran = ranOn, reviewed = (n, s) => handedOver(join(cwd, ".cache/review", String(n)), n, s, true), since = sinceRead, quick = false, said = false, marked = false }) {
  const { pullRequest: pr } = await asks(`pullRequest(number: ${number}) { ${ABOUT} }`), claude = pr.commits.nodes[0]?.commit.status?.claude, again = `npm run review -- ${number} --train`;
  const as = (what, why) => ({ what, why, head: pr.headRefOid }), leave = (why) => as("leave", why);
  if (pr.state === "MERGED") return as("done", "it is merged already");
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
  if (marked && real.why) return leave(real.why);
  if (!marked && !real.why) return as("done", real.cleared ? "it is cleared already, and the next train takes it" : "it needs no clearing: the next train takes it by itself");
  if (!mayClear(people, me, pr.author?.login, changed.map((c) => c.path))) return leave(`${me} can't clear it: see "Who can merge" in docs/reviewing.md`);
  const others = pr.assignees.nodes.map((a) => a.login);
  if (others.length && !others.some((o) => same(o, me))) return leave(`it is assigned to ${others.join(" and ")}. Ask them first`);
  // The card can have changed after the board was read, and the copied text doesn't hold what the card says has to happen first.
  const comments = pr.comments.nodes, card = newestCard(comments, trustedOf(page), number);
  if ((card?.url ?? null) !== decided || (card && !(Date.parse(card.at) <= read))) return leave("its card isn't the one you decided on any more. Look at the board again");
  // The file says so too, but only GitHub can be believed.
  if (card && card.sha !== sha) return leave("its card is about another commit. It needs a new card and a new decision");
  if (card && !card.options.includes("Go")) return leave("its card has no plain Go. Read its choices, then do this one by hand");
  if (card?.first) return leave("its card names something that has to happen first. Once that is done, clear it by hand, or change the card and decide again");
  // Where Claude isn't sure, whoever clears it says why before. That comment has a fixed start, so no other word of theirs passes for it, such as one that takes the Go back.
  const unsure = claude?.state === "PENDING" && claude.description === UNSURE;
  const whys = unsure ? comments.filter((c) => same(c.author?.login, me) && (!c.editor || same(c.editor.login, me)) && c.body.startsWith(`Clearing ${sha}`) && /\p{L}/u.test(c.body.slice(49))) : [];
  const say = wordsOf({ number, sha }, { me, read, unsure }), ours = comments.filter((c) => same(c.author?.login, me) && !c.lastEditedAt && c.body.replace(/\r/g, "").trim() === say);
  if (said && !ours.length) return leave("the comment that says whose Go it was is gone or changed");
  const known = (c) => [...whys, ...ours].some((w) => same(w.author.login, c.author?.login) && w.createdAt === c.createdAt && (w.lastEditedAt ?? null) === (c.lastEditedAt ?? null));
  // Dated when the board was read: whatever anybody said after that stops it, as it does after a real clearing.
  const mark = { context: MARK, state: "SUCCESS", createdAt: new Date(read).toISOString(), creator: { __typename: "User", login: me }, targetUrl: pullUrl(number), description: clearWords(number, me, main.slice(0, 12)) };
  const { why } = await train(asIf(asks, mark, known));
  if (why) return leave(`${why.replace("after it was cleared", "after the board was read")}${/label hold$/.test(why) ? ". If your Go means that it may go now, take the label off yourself, then run this again" : ""}`);
  if (unsure && !whys.length) return leave(`Claude isn't sure. Say why it may go in, in a comment of your own that starts with "Clearing ${sha}: ", then run this again`);
  const failed = await ran(number, sha);
  if (failed) return leave(failed);
  const seen = reviewed(number, sha), moved = !seen.why && await since(cwd, seen.main?.slice(0, 12), main, sha, changed);
  if (seen.why || moved) return as("read", moved ? `${moved}. Read it again: ${again}` : `nobody has read this commit here yet: ${again}`);
  return { ...as("clear", null), say, said: ours.length > 0 };
}

/** Clears one in the order of the `land` skill: say whose Go it was, wait, look again, mark, and look once more. finish.mjs doesn't ask who wrote or took something back right before its mark, and a train can't tell later, so then the mark goes again.
 *  @param {string} sha
 *  @param {{ me: string, see: (more?: { said?: boolean, marked?: boolean }) => ReturnType<typeof look>, marks: () => Promise<{ id: number, state: string, login: string }[]>, post: (words: string) => Promise<unknown>, wait: () => Promise<unknown>, finish: () => Promise<{ ok: boolean, out: string }>, back: () => Promise<{ ok: boolean, out: string }> }} how `marks` lists the `train` statuses of the commit, the newest first
 *  @returns {Promise<{ what: string, why: string | null }>} */
export async function clear(sha, { me, see, marks, post, wait, finish, back }) {
  const first = await see();
  if (first.what !== "clear") return first;
  // A mark has to be later than every comment of a maintainer, also this one.
  if (!first.said) { await post(first.say ?? ""); await wait(); }
  const [before] = await marks(), again = await see({ said: true });
  if (again.what === "done") return again;
  if (again.what !== "clear") return { ...again, why: `${again.why}. If a comment on it says that it is being cleared, say there that it isn't` };
  // It can also fail after it marked, so only the marks say whether it did.
  const done = await finish();
  const [last, now] = await Promise.all([marks(), see({ said: true, marked: true })].map((p) => p.catch(() => null)));
  if (!Array.isArray(last) || !now || Array.isArray(now)) return { what: "failed", why: "it may be cleared, but GitHub didn't say whether that worked or whether somebody stepped in meanwhile. Look at it now" };
  if (!done.ok && last[0]?.id === before?.id) return { what: "failed", why: `it wasn't cleared: ${done.out}` };
  const own = last[0]?.state === "success" && same(last[0].login, me), why = !own || last[1]?.id !== before?.id ? "somebody else changed its mark meanwhile" : now.what === "clear" || now.what === "done" ? null : now.why;
  if (!why) return { what: "cleared", why: done.out };
  // Taking back marks whatever is newest, so only our own mark on this same commit goes.
  if (!own || now.head !== sha) return { what: "failed", why: `${why}, so it may not be cleared. Look at it` };
  const gone = await back();
  return { what: "failed", why: `${why}, so ${gone.ok ? "its mark was taken back" : `its mark has to go, but that failed: ${gone.out}`}. Look at it, then decide again` };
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
  const count = { clear: 0, cleared: 0, read: 0, leave: 0, done: 0, failed: 0 };
  for (const d of decisions) {
    const script = (...a) => run(process.execPath, ["--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "finish.mjs"), String(d.number), ...a], { cwd });
    const see = async (more = {}) => {
      await fetch(`refs/pull/${d.number}/head`);
      const main = await newest(), page = await git("show", `${main}:docs/reviewing.md`);
      return look(d, { read, me, main, page, cwd, ...more, joined: async (n, sha) => { const t = await run("git", ["merge-tree", "--write-tree", main, sha], { cwd }); return t.ok ? changes(cwd, main, t.said.split("\n")[0]) : null; } });
    };
    /** @type {{ what: string, why: string | null }} */
    let r = { what: "leave", why: notGo(d) };
    if (!r.why) try {
      r = !go ? await see() : await clear(d.sha, {
        me, see, finish: () => script("--train", "--at", d.sha), back: () => script("--not"), wait: () => new Promise((done) => setTimeout(done, 10_000)),
        marks: async () => JSON.parse(await must("gh", ["api", `repos/${REPO}/commits/${d.sha}/statuses?per_page=100`], { cwd })).filter((s) => s.context === MARK).map((s) => ({ id: s.id, state: s.state, login: s.creator?.login })),
        post: (words) => must("gh", ["pr", "comment", String(d.number), "--repo", REPO, "--body", words], { cwd }),
      });
    } catch (e) { r = { what: "failed", why: `GitHub or git couldn't say enough about it: ${e.message.split("\n").at(-1)}` }; }
    // A reason can name a file, and a pull request chooses its files' names.
    const why = clean(r.why, 900);
    if (r.what === "failed") process.exitCode = 1;
    console.log({ clear: `✓ #${d.number} would be cleared at ${d.sha}`, cleared: `✓ #${d.number}: ${why}`, read: `? #${d.number} has to be read first: ${why}`, done: `= #${d.number} needs nothing: ${why}`, leave: `- #${d.number} is left alone: ${why}`, failed: `✗ #${d.number}: ${why}` }[r.what]);
    count[r.what]++;
  }
  console.log(`\n${go ? `${count.cleared} cleared` : `${count.clear} would be cleared`}, ${count.read} to read first, ${count.leave} left alone, ${count.done} with nothing to do${count.failed ? `, ${count.failed} that went wrong: look at those with a ✗` : ""}.${go ? "" : " Nothing was changed. Add --go to clear those with a ✓."}`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main().catch((e) => { console.error(e.message); process.exit(1); });
