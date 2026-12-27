# Central Seoul

Build with `npm run new -- "Seoul, South Korea" --name Seoul --at "37.5745,126.9870" --reach 2500 --extract .cache/Seoul.osm.pbf`.

Run `node --experimental-strip-types site/scripts/art/seoul-hanok.mjs` after
each rebuild. It adds curved eaves over the original walls, leaving the
inside of L- and U-shaped houses open. A second run skips existing roofs.
`site/scripts/art/seoul.mjs` and `site/scripts/art/seoul-sejong.mjs` regenerate
the palace, cathedral and monument models when their drawings change.
Run `node --experimental-strip-types site/scripts/art/seoul-palace.mjs`
after rebuilding to split the long court galleries into separate roof runs
and correct the automatic tower heights. Recheck the indexed corners if
the outlines change. `node --experimental-strip-types site/scripts/art/seoul-metro.mjs`
regenerates the station entrances from `.cache/Seoul.osm.pbf`.

- The world terrain put Cheonggye Plaza on a false hill: the surface dropped over 20 m in 80 m near 37.56922, 126.97885. GEDTM30 with road settling brings the difference below 2 m. Check this again if a rebuild falls back to the coarse heights.
- Samil-daero runs at grade beneath Nakwon Arcade. The map labels those carriageways as tunnels. Keep the raised model open, replace both overlapping blocks and include the surface roads on a road refresh too.
- The Tapgol pavilion is mapped as a roof. Anchor its model at 37.571325, 126.988312 with the original way ID so it remains a tour stop.
