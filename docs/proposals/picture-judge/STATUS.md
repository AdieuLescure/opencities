# Picture judge: work in progress

A trial of whether a vision model can catch, in review pictures, the faults maintainers caught by eye. This folder holds the inputs; the report (`docs/proposals/picture-judge.md`) is not written yet.

- `targets.json`: 122 pictures to take, from 86 commits of real pull requests. `kind` is `faulty` (42, a fault a maintainer named), `fine` (45) or `after` (35, the same fault after its fix). `fault` uses the names in `rubric.md`, and `pr` and `note` say where it came from.
- `rubric.md`: the blind judge's prompt, with ten named faults and a JSON answer.
- `blind.py`: copies the downloaded pictures to random names, writes `key.json`, and makes batches of 20.
- `shoot.mjs.txt` and `picture-judge.yml.txt`: copies of the picture job in andyszy/opencities-runner-lab (`picture-judge/shoot.mjs`, `.github/workflows/picture-judge.yml`). It checks out each exact commit, keeps only that place, and takes framed views on Linux with SwiftShader. These pictures come from the lab's framing harness, not from `site/scripts/shots.mjs` or the review pictures in `pull-request.mjs`.

Plan: run each picture blind through two models (one GPT-class, one Claude-class), three readings each. Then score each fault by catches on `faulty`, false alarms on `fine` and `after`, and disagreement between readings, and say which faults a picture judge can carry.
