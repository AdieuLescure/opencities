# A lane for places: a trial

`site/scripts/place-lane.mjs` says, for a pull request that adds a place or changes one place, whether it could merge without a person, and every reason it couldn't. It is a trial. It merges nothing, clears nothing, sets no status or label and writes no comment. `.github/workflows/place-lane.yml` runs it every six hours on main's own code and writes only its job summary. It fetches a pull request's files as data and reads them with git, never checking them out or running them, with no secrets and only read permission, as `claude-review.yml` does.

```sh
node site/scripts/place-lane.mjs 1048 1052   # these pull requests, as they are now
node site/scripts/place-lane.mjs --open      # every open one
node site/scripts/place-lane.mjs --history 1048 --json   # for the backtest: the first version that would have passed, and what happened after it
```

## The rules it applies

Each comes from AGENTS.md, BUILDING.md or docs/reviewing.md. "Exact" means a machine decides it the same way every time from numbers GitHub's runners measure, not from timings or judgement.

| Rule | How | Exact |
| --- | --- | --- |
| Only files of one place, plus a new `builder/cities/<country>-<place>.mjs` and new `site/scripts/art/<place>*.mjs` | The changed files | Yes |
| Nothing outside the place is modified or deleted | The changed files | Yes |
| A new builder file's `box` holds its place and touches no other city's box | The box, read as text | Yes |
| Every file in the place is one that `npm run check` reads | A list taken from `checkPlace` | Yes |
| The checks "places", "tests" and "build" passed on that exact commit, from `check.yml`, and none failed | GitHub's checks | Yes |
| `npm run check` for the place, including the 10 MB and graphics memory limits, landmarks, sources and the shared map, and `npm run neighbors` | Inside "places" | Yes |
| Other places' `npm run check` results are unchanged | Follows from the two rules above, when main's rules haven't changed | Yes |
| Main's rules didn't change since the pull request branched: no file that `npm run check` or `npm run neighbors` imports | The import closure, read with git | Yes |
| Claude's review is green, not "unsure" and not missing | Its status and its words | Yes, as far as Claude's review goes |
| Not a draft, no `hold`, joins main cleanly, meant for main | GitHub | Yes |
| `maintainers` of a new place is its author, and `by` in each building, bridge, business and model too | The files | Yes |
| `place.json` lists five landmarks | The file | Yes. Whether each opens is not |
| No phone number or email in a name or address, nothing that says it is a private home | The files' text | Partly: it finds what is written, not which buildings are homes |
| No link to Google, Apple, Bing, Yelp or Tripadvisor outside the files made by commands | The files' text | Partly: a shape traced by eye leaves no link |
| No country's name as the place's own translation | `names` in place.json | Yes, for the cases it knows |
| Own code, a builder file or drawing script | Always sends it to a person | - |

`Sizes` only informs and never fails, so the lane doesn't count on it.

**What a machine can't decide today**, so a person still has to, listed as `CANT` in the script:

- how the place looks: floating, sunk or misplaced buildings, blocks across roads or in water, trains or roads through buildings, wrong colours, gaps at a border
- whether the sources are right, and whether a height matches its source
- whether the opening view and the walk start show the best-known landmark
- whether the five landmarks are the ones visitors know best, and whether each page opens and names the right building
- whether a detailed model is drawn from an open source and shows nothing invented, such as people or logos
- speed in a browser: timings differ from run to run, so no limit on them can be exact
- which buildings with an address from the map are or may be homes, whose addresses come out
- whether a recent building or statue is protected by copyright where the place is, so it must stay plain
- whether a name or a Wikidata number is the right one, and not a neighbouring place's

## The backtest

It ran over the 160 newest merged pull requests that added a place, merged from 25 to 28 December 2026. For each one, every version that had checks was judged against main as it was just before the pull request merged, and the first version that would have passed was kept. Then a model read the reviews, comments and later commits of each pull request that would have passed, and said whether a maintainer asked for a change, or made one, after that version.

| What it ignores | Would have merged | Of those, a maintainer still asked for a change |
| --- | --- | --- |
| Nothing: the lane as written | **0** | 0 |
| Stale rules (a merge train reruns the checks on newest main) | 1 | 0 |
| Claude's review missing or unsure | 1 | 0 |
| The place's own code | 1 | 1 |
| Claude, and stale rules | 8 | 1, and 2 minor |
| Own code, and stale rules | 5 | 2, and 1 minor |
| Claude, and own code | 9 | 2 |
| All three | 55 | **22**, and 5 minor |

Claude's review statuses exist only since 27 December, so most of these pull requests never had one; that one rule alone sends 142 of the 160 last versions to a person. The other common reasons on the last version: main's rules changed since it branched (130), the place's own code (126), files outside the place (91), checks missing or failed (64), and private data (16).

**What the reviews caught after a version the loosest lane would have passed**, none of which a rule here catches:

- **Copyright:** recent temples, halls and statues, in nine Thai places, that had to be made plain or taken out
- **Privacy:** addresses of buildings that are or may be homes, removed while merging or after a review (seven pull requests); a home's name and address; names of people in shop data
- **How it looks:** a stadium roof floating over its stands; hills cut flat at 50 m across two maps
- **Facts:** the neighbouring city's Wikidata number; a height that didn't match its source
- **The view:** an opening view inside a building
- **Sources:** detail traced from photos without a license; a license link that didn't show the license; a missing credit for a laser scan

Earlier reviews caught other faults of the same kinds: metro trains through solid stone, invented people drawn into a model, a private phone number in shop data, and a country's name used as a translation. The lane catches an email address anywhere, a phone number typed into a name or address, and the country's name. It doesn't catch the trains or the people.

**Open pull requests**, on 29 December: 25 open, 13 about one place, none in the lane. The most common reasons are changes outside the place, the place's own drawing scripts, stale rules, shared builder code, and Claude unsure or not yet run.

## What this suggests

- Most new places use their own drawing scripts or builder code, and a person has to read code. A lane that excludes code reaches few places.
- Even with every exact rule, a lane that waived Claude would have let through a privacy, copyright or looks problem in about 4 of every 10 places it passed. Claude's review is the only rule here that reads for those, and it has run for two days, so its false-pass rate on places isn't known yet.
- Three of the misses could become exact rules: a home's address (an address on a building that OpenStreetMap calls a house, with no name), a Wikidata number whose label doesn't match the name, and a license link that the checks open. The rest need a person, or a judge that looks at pictures.

Possible wording for docs/reviewing.md, if the trial is ever switched on: "A pull request that only adds a place, with no code of its own, passes every check on newest main, and has a green review from Claude, is listed as *in the place lane* in the trial's summary. A person still merges it, after looking at its pictures and taking the tour."
