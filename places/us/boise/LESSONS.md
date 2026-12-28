# What Boise taught us

- **The temple is 6.6 km from the Capitol,** so the map is centered between them: `--at "43.605, -116.236" --reach 5200 --most 44200`, with `--near` on the temple and `--mid` on the Capitol.
- **The scan of 2024 is only shared as plain files,** 144 of them and 10.9 GB, and it took about an hour to read. `npm run measure` starts from nothing when it stops.
- **An open stadium has no map id in `scene.json`.** It is a plain ring under `stadiums`. A model takes its place only when `--at` lies inside that ring, here in the west stand, because this ring is the west half of the bowl.
- **The stadium's north end is newer than the scan.** The model leaves it out, and the map's own building stands there.
- **`slate` draws standing seams,** as on a lead roof. The temple's roof is laid in courses of `dull` in four grays instead, and its granite is `paint` with fine joints.
- **Order after `npm run new` or `measure`:** the temple with `--replaces w1184561635,w1184561636,w1184561637,w1184561638,w1184561639,w1184561648`, its grounds with `--partly --open`, the stadium, then `node site/scripts/art/boise-floors.mjs`.
