# What Exeter taught us

- **A long wall over a hill needs the map's own ground.** `site/scripts/art/exeter-walls.mjs` reads how tall the city wall is from the laser scan, and then stands it on the ground heights in `scene.json`. With the scan's own ground, parts of the wall would float or sink, because the map's ground is smoother. Run it again after the ground changes.
- **Trees grow over the walls.** The scan reads their tops, so each spot takes a low value of the 13 spots around it, and no part is taller than 5.5 m.
- **The wall holds up the land behind it in many places.** By Bartholomew Street the city is up to 6 m higher than the ground outside. The map's ground is a grid of 16 m, so this drop looks gentler than it is.
- **Bridges over a road in a cutting need the scan.** Worked out from the ground alone, five of them dived toward the A30 as steeply as 96%. `decks: englandDecks`, made for Birmingham, reads their real height, and the steepest piece is now 17%.
- **A field needs a little height.** The map's ground under Sandy Park differs by 40 cm, so the field lies 40 cm above the spot that the stadium stands on. Lower, the ground comes through the grass.
- **The east stand of Sandy Park is newer than the scan.** It was rebuilt in 2022, so its height is estimated.
- **Rougemont's gatehouse stands on a slope.** Inside the castle the ground is 2 to 4 m higher than outside, so heights in the drawing count from outside.
- **The colors of old houses are guesses.** The national list of old buildings says where one stands, but not what it is made of in a form that a script may read. `builder/cities/gb-exeter-listed.json` sorts them by where they are, and `builder/listed.mjs` paints them.
- **Stone looks paler up close than from far away.** So the colors in `exeter.mjs` are deeper than the real stone, and `far` lightens the simple shapes.
- **Still plain:** the warehouses on the Quay, St Davids station, St James Park, the medieval Exe Bridge and the university.

To build the place again, get an extract of the city, such as from [Slice OSM](https://slice.openstreetmap.us), and keep it as `.cache/Exeter.osm.pbf`:

```sh
npm run new -- "Exeter, England" --at "50.7170,-3.5130" --reach 4500 --most 44200 --extract .cache/Exeter.osm.pbf
```

It keeps the landmarks. To change one, edit its script in `site/scripts/art/` and run it, such as `node site/scripts/art/exeter-churches.mjs places/gb/exeter stdavid`.
