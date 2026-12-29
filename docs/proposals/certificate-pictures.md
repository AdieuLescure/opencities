# Certificate pictures: a postcard of what each pull request made

A proposal, with the code that needs no secret already in this pull request. With nothing switched on, every
certificate looks as it does today, except that a card with a map now prints the map's credit.

## What a certificate shows today

Each merged pull request has a page at `/contributors/USER/NUMBER` and a card at `/certificates/USER/NUMBER.jpg`,
drawn by `site/src/lib/certificate.tsx`. The page's `og:image` and `twitter:image` are that card. Its words come
from `tell()` in `site/src/lib/pull.ts`, from the list of changed files. Its picture is the changed place's
`preview.jpg`, its opening view, or the logo when many places or only code changed. So the certificate of the
Bishop Museum ([#985](https://opencities.dev/contributors/andyszy/985)) shows all of Honolulu, and the credit line
that the map data's license asks for was cut off at the card's edge.

## What changes

**A postcard: a picture of the live site, of the thing the headline names.** After a deploy, a job on a Mac opens
the live site like a visitor, frames the building or place, and keeps one picture. The certificate uses it when
there is one, and otherwise draws what it draws today.

```mermaid
flowchart LR
  M[Merge to main] --> D[Vercel deploys]
  D --> W["postcards.yml on macos-15, main's code only"]
  H[Every hour] --> W
  W -->|"/api/version has the merge?"| L[opencities.dev, like a visitor]
  W -->|"only this step has a key"| R[("R2: postcards/NUMBER.jpg and NUMBER.json")]
  W -->|"no key"| A[Artifact of the run]
  R --> C["/certificates/USER/NUMBER.pVERSION.jpg"]
  C --> P["page, og:image, twitter:image, share button"]
```

### The taking side: `site/scripts/postcard.mjs`

- **Only once the change is live.** It reads the merge commit from GitHub and asks the site's `/api/version`
  whether that commit is in what is deployed, with `isLive()` from `site/scripts/pull-request.mjs`. If not, or if it
  can't tell, it takes nothing and says why. The hourly run tries again.
- **The words first, then the camera.** It reads the certificate's headline and what it should show from
  `/certificates/USER/NUMBER.json`, which this pull request adds. Until that is deployed, it works them out with the
  site's own `tell()`, from GitHub's list of files and the live `works.json` and `index.json`.
- **The camera follows the headline:**

  | The headline names | The camera |
  | --- | --- |
  | A building or 3D model | The tour's framing, `city.show()`: at the building's own height, from a side that nothing hides, with no outline or label. Opening its page instead, `city.select()`, frames it for the panel beside it, and on a slope that left it at the bottom edge under a yellow outline |
  | A bridge with a clickable shape | The same |
  | A new place | Its opening view, `view` in `place.json` |
  | A business, a bridge without a shape | Nothing: no postcard |
  | An improved place, many places, or code | Nothing: no postcard |

- **Nothing to picture means no postcard.** The certificate keeps today's picture: the place's preview, or the
  logo. That is the honest answer for [#736](https://opencities.dev/contributors/andyszy/736), which changed the
  street signs of 29 places. Its words name no place, the signs are small, and they show only to a walker. The
  spike's best street shot had a wall over a third of it. So #736 keeps its logo card.
- **A good picture or none.** It waits until four looks in a row agree and refuses an empty map, with `isStill()`
  and `isBlank()` from #805. It hides the viewer's credit before the picture and keeps its words, because the card
  prints them.
- **What it writes:** `NUMBER.jpg` (1200 x 1260 at twice the pixels), `NUMBER.json` with the place, the credit, the
  headline and the time, and `NUMBER.log.json` with the plan and why.
- **Nothing to picture is kept too,** as `NUMBER.none.json`, so the hourly run doesn't try that pull request again.
- `node site/scripts/postcard.mjs OUT due` takes the 20 newest pull requests merged in the last three days that have
  neither a postcard nor that note. The next hour takes the rest. `--due` only prints their numbers. `node site/scripts/postcard.mjs --send OUT` sends a folder to R2 under `postcards/`, the picture
  before its `.json`, with the same `R2_*` keys as `site/scripts/maps.mjs`. Without a key it does nothing and says
  so.

The workflow is in [`postcards.yml.txt`](postcards.yml.txt), not in `.github/`. A minute on Linux lists what is due,
and a Mac starts only when something is. Both check out `main`, have `contents: read`, and only the last step gets
the key. Without the key, the postcards stay as an artifact of the
run.

### The page side

- `site/src/lib/postcard.ts` reads `POSTCARDS_URL/NUMBER.json`, or `public/postcards/NUMBER.json` when that is not
  set, as on forks and local copies, where it is empty. **A postcard is used only when its headline is the
  certificate's headline,** so words and picture can't disagree. A changed headline, or one in another language,
  falls back to today's picture.
- **The same picture everywhere.** The page's `<img>`, `og:image`, `twitter:image` and the share button use one
  address, `/certificates/USER/NUMBER.pVERSION.jpg`, where the version is the postcard's time. A new postcard gets a
  new address, so X and LinkedIn fetch it again. The old address, and the one without a version, lead to the
  current card with a redirect.
- **The credit is on every card with a map,** in a band at the bottom right that wraps when it is long, as for
  Stockholm. A credit in Greek, Cyrillic, Chinese, Japanese, Korean, Hebrew, Arabic, Devanagari or Thai letters
  gets the Noto font for them, already in the repository. The logo card has no map, so no credit.
- Nothing loads the 3D viewer. The card is drawn as before, with `next/og` and `sharp`.
- `/certificates/USER/NUMBER.json` gives the headline, the sentence and what to show, for the taker.

## The pictures

Taken from the live site by `postcard.mjs`, and drawn into cards by this pull request's `certificate()`, in the lab
repository on GitHub's `ubuntu-24.04` runners with software drawing (runs 52423232888 and 52425961117). The words
are the site's own headline, as no suggested headline is read yet. Each "today" card is today's picture with this
pull request's credit band.

| Pull request | Today | With a postcard | The postcard |
| --- | --- | --- | --- |
| [#989](https://opencities.dev/contributors/tbrecheisen/989), a 3D model | ![](certificate-pictures/today-989.jpg) | ![](certificate-pictures/card-989.jpg) | ![](certificate-pictures/989.jpg) |
| [#987](https://opencities.dev/contributors/tbrecheisen/987), a new place | ![](certificate-pictures/today-987.jpg) | ![](certificate-pictures/card-987.jpg) | ![](certificate-pictures/987.jpg) |
| [#985](https://opencities.dev/contributors/andyszy/985), a building | ![](certificate-pictures/today-985.jpg) | ![](certificate-pictures/card-985.jpg) | ![](certificate-pictures/985.jpg) |
| [#736](https://opencities.dev/contributors/andyszy/736), 29 places | ![](certificate-pictures/today-736.jpg) | The same: nothing to picture | |

#989 and #987 are what this is for. In #985 Hawaiian Hall is in the picture, but low, with taller neighbors in front
of it: the tour's framing is better than the panel's, and still not as good as a hand-picked view.

## The headline

A separate pull request lets the review suggest a headline, and keeps it only when the code's checks pass:
it starts with the username, is at most 60 characters, names at least one place, building, bridge or model that the
pull request changes (never a business, and the names are checked too), and every other word is from a short fixed
list of verbs, small words and parts of buildings. So it can't name a person, a business or a country. Any error
means no headline, and the review is posted as before. The review keeps it in a hidden line of its own comment. On
41 merged pull requests, 29 suggestions passed, 7 were dropped and 5 were empty. The suggestions in that trial were
made offline with the same instructions, not by the review's own call, which needs its key. Reading it on the
certificate is a later step, and it would also require the headline to name what the postcard shows.

## When it fails

| What goes wrong | What people see |
| --- | --- |
| No postcard yet, an old pull request, or no `POSTCARDS_URL` | Today's card |
| Nothing to picture | Today's card |
| The change isn't live yet | Nothing yet. The hourly run tries again |
| The view never stands still, or is empty | No postcard. The next run tries again |
| R2 doesn't answer | After 5 seconds, today's card |
| The headline changed after the postcard | Today's card, until a new postcard |
| A bad picture | A maintainer deletes `postcards/NUMBER.json`, and today's card is back |

## To switch it on

| Step | Who | Cost |
| --- | --- | --- |
| 1. Merge this pull request | A maintainer | Nothing changes yet, but the credit on cards |
| 2. Make an R2 key that can read and write only the bucket behind `maps.opencities.dev`. R2 can't limit a key to one folder, so for a stricter key make a bucket of its own with its own domain, and change `POSTCARDS_URL` in the workflow and in step 6 | William, in Cloudflare | Free |
| 3. Add it as `POSTCARDS_R2_ENDPOINT`, `POSTCARDS_R2_ACCESS_KEY_ID` and `POSTCARDS_R2_SECRET_ACCESS_KEY`, secrets of the repository | William | Free |
| 4. Copy `docs/proposals/postcards.yml.txt` to `.github/workflows/postcards.yml` | A maintainer, with William's yes | A minute of Linux each hour and after each deploy, and a Mac only when something is due: about 3 minutes plus 1 for each postcard. Free for a public repository, but the Mac shares the queue with the review pictures |
| 5. Run it once by hand with `numbers: 985` and look at the artifact and at `maps.opencities.dev/postcards/985.jpg` | A maintainer | |
| 6. Add `POSTCARDS_URL=https://maps.opencities.dev/postcards` in Vercel for production | William | It takes effect at the next deploy. No new builds |

Storage: a postcard is about 200 to 400 KB, so 1,000 are under 0.4 GB, within R2's free 10 GB. Serving costs
nothing on R2. The site asks for a postcard's `.json` at most every 5 minutes for each certificate, and draws a card
at most once an hour, well within R2's free 10 million reads a month. To switch it off, remove `POSTCARDS_URL`.

## What isn't proven

- **A Vercel build.** The page side passes the type check and the tests, and its cards were drawn by the real
  `certificate()` in the lab, but not by a deployed site reading a real `POSTCARDS_URL`.
- **The trigger and the upload.** `deployment_status` from Vercel, and the send to R2 with a real key. The step
  without a key ran in the lab and left the postcards as an artifact, as it should.
- **The Linux job that lists what is due** ran here, not in a workflow.
- **A Mac.** This round's pictures were drawn on Linux, in software, because the lab's Mac queue was full. They
  look right, but the proposal takes them on a Mac.
- **Social previews.** No card was checked with X's or LinkedIn's validators.
- **Framing on a crowded block.** #985 shows that the tour's framing can leave a building behind its neighbors.
- **Many places.** #736 gets no postcard. A picture for a change across many places needs its own design.
- **The headline on the certificate.** The review's suggestion is kept in its comment, but nothing reads it yet,
  and it was tried only in English.
