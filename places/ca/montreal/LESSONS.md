# Montreal

- **A mapped tower can hide how low its base is.** Where mappers had drawn a few sections of a city block, the whole block got the tower's height: Complexe Desjardins stood 64.5 m tall over 29,220 m². `bases` in `builder/canada.mjs` now measures only the ground that no section covers, and splits off a tower that nobody drew, such as Place Ville Marie's.
- **One building can lie inside another.** The bus terminus is on the lower floors of 1000 de la Gauchetière, and got all of that tower's sections, so the page of the terminus said 205 m and the tower's said 50 m. `INSIDE` in `builder/cities/ca-montreal.mjs` leaves the terminus out.
- **The Olympic Stadium isn't on the tour.** Its tower is closed until spring 2027, and its roof is being replaced. As an open stadium it has no building to click either. Look at it again when it opens.
- **The scan is from 2023.** What was built later keeps the map's word, such as the 35 floors at 45.4960, -73.5669. A tower of 126 m at 45.4953, -73.5714 stands in the scan, but the map still calls it a building site, so it is drawn as one.
- **Only part of the houses stay single.** Mappers drew about 67,000 buildings here and the map holds 44,200, so small row houses are joined into blocks. The largest buildings and all with a name stay single.
- **The Oratory stands on a hillside** that rises 29 m under its outline. Heights count from the average ground there.

The five landmarks are in `buildings/`, so they stay when the map is built again:

```sh
npm run new -- "Montreal, Quebec" --at "45.5253,-73.5743" --reach 4000 --most 44200
npm run tree-shapes -- places/ca/montreal
npm run dev
```

The map is a December 2026 snapshot. Colors, windows and the kinds of most trees are estimated.

The Jacques-Cartier Bridge first had its road 12 to 25 m above the river, where the scan has it at 47 to 55 m. Its towers and road height are now in `bridges/`. East of the island, over the Seaway, its trusses are still left out.
