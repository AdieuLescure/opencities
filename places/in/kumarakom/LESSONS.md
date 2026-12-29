# Lessons from Kumarakom

- **A coastline near the edge of an extract can drain a whole map.** Pieces of the sea's coast in a corner that never cross the map made the builder find no land at all, and every lake and canal disappeared. Cutting the extract without `natural=coastline` brought the water back. Vembanad Lake is mapped as water, so nothing was lost.
- **Canals here are lines without a width, and the builder leaves those out.** `rivers` in `builder/cities/in-kumarakom.mjs` brings back 395 of them, 8 m wide for a canal and 6 m for a stream. Both widths are estimates.
- **Treetops can fill a whole map.** The canopy height map has far more crowns than can be drawn. Each square of 9 m keeps its tallest one, and squares far from the sights are thinned out by chance.
- **Rice fields are the gaps between the trees.** So pick the day for the greenery by the rice as well as by the clouds. On 23 December 2026 most of it stood green.
- **A bridge's model counts its heights from its road, not from the ground.** Our bund first stood 4.4 m too high, with the map's road hidden inside it.
- **A bridge over 1 km long needs several models, and each needs the whole road.** One model reaches 500 m at most. The map's road is a single line from bank to bank, so `along` must hold all of it, or it isn't raised. Parts with the same map id need `partly`, or each replaces the one before.
- **`bar` in `site/scripts/art/tools.mjs` lists its faces from the inside.** `drawing` in `kumarakom.mjs` turns them around.
- **Photos of a yard find false houses.** Satellite outlines put two houses in front of a church and one beside a temple, where photos show open ground. `inYard` in `in-kumarakom.mjs` leaves them out.
- **What isn't known:** two temples and two churches have simple shapes from photos of one or two sides each. We found no open photos of the village's other places of worship, so they keep their plain blocks.
