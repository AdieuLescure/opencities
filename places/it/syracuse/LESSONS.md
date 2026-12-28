# Lessons from Syracuse

- **The whole of Ortigia is on the map,** from the bridges to Castello Maniace. 29 of its 1,486 mapped structures aren't drawn on their own: ruins, canopies, kiosks, and three that the castle's model replaces.
- **The town's map leaves out about 1,600 buildings.** They come from the island's map now, through `beyondTown`. Before that a parking garage stood three times too high.
- **`npm run new` drops `pits` from `place.json`.** The seats of the Greek Theatre and the garden of the Temple of Apollo lie below the street, so put both cuts back after a rebuild. Their scripts print them with `--pits`.
- **Look at the ground after a rebuild.** Castello Maniace, the theatre and the temple count from the map's own ground (5.2, 16.2 and 3.5 m above the sea). If that changes, change the number at the top of their scripts and place them again.
- **The Santuario della Madonna delle Lacrime is 94 m high here.** That is a cone of 74 m with a crown of 20 m, from [City Map Sicilia](https://www.citymapsicilia.it/en/structure/sanctuary-of-madonna-delle-lacrime-our-lady-of-tears/?c=to-see), and an aerial photo measured against the survey gives about 95 m. A magazine page on the sanctuary's own site says 103 m without a source.
- **No published height was found** for the cathedral, the castle and the theatre. The survey gives their walls, and photos the rest.
- **Ortigia's old tiles are pale and sandy.** The builder's usual clay is far too red here, so `roofIn` takes `canal`.
