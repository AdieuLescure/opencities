# What we learned building Strasbourg

## Ground

- **France's laser scan ends just inside Kehl, and its last cells can read as 0 m.** Eight of them dug a shaft 130 m deep on the German bank, and moved the map's zero down to 5 m below the sea. `ground` in `builder/cities/fr-strasbourg.mjs` leaves out anything below 120 m. Look at `hills.low` in `scene.json` after building a town at a border: it should be close to the lowest real ground, here 127 m.
- **The world's heights take over in Kehl without a step you can see.** At the edge the two differ by 0.7 m in the middle case.

## Heights

- **Kehl's heights are estimates.** IGN BD TOPO stops at the Rhine, so 3,000 or so of the 4,900 estimated buildings are there. Baden-Württemberg's survey office has open 3D buildings, which would be the next step.
- **Check the heights of the European Parliament's parts, not only its top.** OpenStreetMap had 72 m for the tower and 63 m for the sloping hall. The city says 60 m for the tower, and the scan shows the hall's roof rising from 22 to 46 m.
- **The scan misses thin spires.** It gives the cathedral 130 m instead of 142 m, and Saint-Paul 59 m instead of 76 m, so their published heights stay.

## Shapes

- **The Barrage Vauban is a bridge on the map, not a building,** so nothing was drawn there. It is a model, made by `site/scripts/art/strasbourg-vauban.mjs`, with its eaves, terrace and parapet measured in the scan.
- **The cathedral has 469 parts on OpenStreetMap, but the builder kept 173.** It leaves out the thinnest ones, so the spire stopped at 138 m. `buildings/r3541088.json` holds all of them, in the pink of Vosges sandstone.
- **Look at every landmark up close, not only the ones you improved.** The Palais du Rhin came out as a blue glass office block, because the map only says that it is a public building. It is a sandstone palace with a red dome. `buildings/r226986.json` gives it its wings, courts, dome and portico, with heights read in the scan.
- **The city shares a 3D model of every building** (Maquette 3D 2022, Licence Ouverte 2.0), in squares of up to 176 MB: https://data.strasbourg.eu/explore/dataset/odata3d_maquette_2022/. It could give the cathedral and the Palais Rohan their real roofs.
- **OpenStreetMap calls the region "Great East" in English.** Everybody says Grand Est, so `region` in `place.json` says that. Look at it again after a rebuild.

## Trees

- **The city lists 84,198 trees with their species and height,** and 0 means that nobody measured it.

## Walking

- **The square in front of the cathedral is too narrow to start in.** The avatar stood beside a dark wall. The walk starts on the Quai des Bateliers instead, with the river in front and no building before the spire.
