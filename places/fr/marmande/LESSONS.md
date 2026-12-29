# What we learned building Marmande

- **The scan leaves out thin towers.** IGN's surface model (MNS) has the nave, the choir and the bell tower of Notre-Dame, but its stair tower, which is taller than the roof, is missing, and so are the pinnacles and crosses. Compare the scan with a photo of each front before you trust its outline.
- **Look for a second building under a cloister or a platform roof.** The gallery along the church is a building of its own on the map, and it was drawn as a block of flats in front of the windows. The hall over the station's platforms came out as a tiled house. Both have their own file in `buildings/`.
- **Cut a scan along the building, not along the map.** Turned by the direction of the nave, the heights every 2 m read like a plan: eaves, ridge, aisles and buttresses each fall in one row. `site/scripts/art/marmande.mjs` draws in those meters.
- **`site/scripts/art/ign.mjs` works for any French town.** It holds the method of `cognac.mjs` for shaping a building straight from the scan. Give it a small box and an id.
- **A model that looks right from the air can have a closed window.** The brick between the station's arches covered their half-round windows, because an arch that rises above its wall is left out of the `wall` tool without a warning. Stand in front of the building at eye height before you call it done.
