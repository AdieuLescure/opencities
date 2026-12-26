# Lessons from Phang Nga

- **The world's heights blur small limestone islands.** Ko Tapu, a rock 20 m high, stood on a false hill of 13 m, and the cliff over Ko Panyi was only 8 m high. Copernicus GLO-30 misses that cliff too. `builder/cities/th-phang-nga.mjs` uses each island's own outline from OpenStreetMap: sea outside it, and a steep edge inside. Add an island to its list to mend another one.
- **A 3D model can stand where the map has a wood.** OpenStreetMap maps Ko Tapu as a small wood, so a tree grew in front of it. The builder that made this map kept trees off every model that isn't a bridge. `main` doesn't do that yet, so look at Ko Tapu after a rebuild.
- **The map lacks most of the forest and mangroves.** They were read from ESA WorldCover with code that isn't in `main` yet either, so a rebuild without it loses them.
- **OpenStreetMap can name private homes.** Family houses came in with a name or an address, and a rebuild brings them back. Before a pull request, look through `facts.json` and `about.json` for them, and through links in `street.json` for phone numbers and personal pages.
