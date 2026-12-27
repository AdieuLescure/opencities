# What we learned building Rouen

## Size

- **Count the outlines before you choose the reach.** The land register cuts Rouen's old town into small pieces, so OpenStreetMap has about 73,500 building outlines within 3 km of the cathedral, 108,000 within 4 km and 150,000 within 6 km. `--reach 3000 --most 44200` keeps the old town, both banks of the Seine and the hill of Bonsecours, and stays under 10 MB.
- **The Seine needs what the Garonne needed.** Seagoing ships moor at Rouen's quays, and the hills rise 150 m beside the river. `builder/cities/fr-rouen.mjs` copies Bordeaux: IGN's bare ground with a height every 16 m, and wide water leveled.

## Heights

- **A scan can catch a monument under repair.** IGN's surface model shows a flat platform at exactly 101 m around the cathedral's spire, and the Saint-Romain tower ends at 68 m in it, while a photo of 2025 shows its slate roof. A level patch at a round height on a spire is a scaffold. The spire has its published height, the tower keeps the map's 80 m, and the scan is used everywhere else.
- **The map's parts were right for the towers and wrong for the low roofs.** OpenStreetMap's parts of the cathedral, Saint-Ouen and Saint-Maclou are within about 1 m of the scan on every tower. But all aisles and chapels of the cathedral had 14 m, and the scan has 19 to 23.5 m. To measure one part, count only the cells that no higher part covers and that lie 1 m in from its edge, or the wall of the nave is measured with the aisle.
- **Ask from where a published height is counted.** The map gave the Archives tower 104 m, and the regional culture office gives 90 m, and 104 m above the Seine. In the scan its roof is 81 m above the ground beside it, which is 89.6 m above the sea, and its plant room reaches 84 m. The file gives the measured height and says so in its notes.
- **A tower can stand beside its outline.** The scan has the Archives tower a few meters southeast of its outline on the map. Its footprint is the box around every cell more than 60 m above the ground, turned along their longest direction.
- **The basilica of Bonsecours and the church of St Joan of Arc had no published height.** The map drew them 13 m and 8 m tall. The scan gives 47.6 m for the spire and 29 m for the crest of the church's roof.

## Shapes

- **A steep roof takes the color of its wall.** A sloping face with more than 12 m of roof on a wall that has a look is drawn as a wall, so the slate roof of the Saint-Romain tower came out in stone. It is now a section of its own, in slate, with `"windows": "none"`.
- **A recent church stays plain.** The church of St Joan of Arc was finished in 1979, and its architect died in 1991, so its design is protected in France until the end of 2061 (see "A building can be protected by its architect's copyright" in `BUILDING.md`). It has a pale base up to the eaves at 8 m and five plain slate slopes above, which follow the scan: a low slope from the west, a crest, and a fall toward the east. The Archives tower is two plain blocks for the same reason.

## Tour

- **A sight can be a point on the map.** OpenStreetMap holds the Aître Saint-Maclou as a node, and the galleries around its courtyard are a building without a name. The tour uses that building's id with the node's Wikidata number, so `npm run languages` finds its names, and `npm run ready` puts the name in `facts.json`.
