# What we learned building Oelde

## Heights

- **North Rhine-Westphalia is measured too, up to the gutter.** The state's own server resets connections from many data centers, but [EUBUCCO v0.1](https://doi.org/10.5281/zenodo.7225259) holds its 3D model under the ODbL, and `builder/nrw.mjs` reads only the squares it needs from that 67 GB file. In Oelde, 19,491 of 21,240 buildings got a measured wall height. Another town in the state only needs a box in `builder/records.mjs`.
  - **Compare with heights on the map first.** Garages agreed to 10 cm, but houses of 9 m read 4.2 m, because the number stops where the roof begins. The viewer adds typical roofs to small houses by itself, and the panel never shows a wall as a building's height.
  - **EUBUCCO v0.2 isn't newer data here.** Its heights in this state are estimates, marked `estimated` in `height_source`. The heights in the vector tiles of basemap.de, always a multiple of 3 m, are typical values too.
  - **Mapterhorn has the state's laser scan of the ground,** and `mapterhornGround` in `builder/portugal.mjs` reads it for any region.
  - **Download the map from [OpenStreetMap France](https://download.openstreetmap.fr/extracts/)** when Geofabrik can't be reached. A town near the edge of two files needs both, cut to its box and merged with `osmium`, with only the newest version of each object kept.

## Ground, photos and trees

- **Paint the roads into a photo of a wide map.** Oelde's widest photo has 3.5 m to a pixel, so lanes vanished between the fields, and trees and their shadows hid the streets in town. `roads: true` in `PHOTOS` lets `paintRoads` draw the map's own roads over the photo at three quarters of their strength. Footways and farm tracks aren't in `scene.json`, so for North Rhine-Westphalia they come from the state's land register, as areas with their real width. Check one crossing up close: the photo, the map and the register agreed within a pixel.
- **Some photos can only be fetched from home.** North Rhine-Westphalia's servers (`*.nrw.de`) refuse many data centers, so run `npm run new` there on a computer at home. The state flies in March, when the trees are bare. Fields and streets look right, but woods are brown from above, and the infrared photo can't show where trees stand.
- **A country town needs sharper photos far from its middle.** Oelde's castle stands 4 km from the market square. `fine: true` in `PHOTOS` doubles the photos of a place, and `--mid` puts one of them on the castle.
