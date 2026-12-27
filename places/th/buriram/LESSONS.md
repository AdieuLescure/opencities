# What we learned building Buriram

- **A race track can be a flat model.** The builder draws only public roads, so the lap of the circuit was missing. `site/scripts/art/buriram.mjs` lays OpenStreetMap's line on the map's own ground as a thin ribbon. Three things matter: a model may reach only 500 m from its own spot, so the lap is cut into ten. Each piece's own spot is its lowest point, because the builder sinks whatever lies lower into the ground. And each piece needs `"open": true`, so people can walk on it. Run the script again when the ground changes.
- **A landmark without an outline can use its map node.** The city pillar shrine is only a point on OpenStreetMap. Overture has its outline, and the point and the spots of two Commons photos show which one it is.
- **Recent landmarks are simple shapes.** The stadium, the circuit, the shrine, the castle and the Buddha are all from 1969 or later, or have no known date. Signs, emblems, carving, faces and statues are left out.
- **The famous temple is too far away.** Phanom Rung is about 50 km from the city, so it needs a map of its own.
- **Uncertain:** nearly every height. Only the circuit's grandstand has one on the map, marked as approximate. Buriram Castle's only open photo is against the light, so its colors and parts are our best guess.
