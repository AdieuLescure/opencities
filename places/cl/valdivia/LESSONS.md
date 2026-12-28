# Valdivia

To rebuild, run

    npm run new -- "Valdivia, Chile" --at="-39.8142,-73.2459" --reach 6000
    node site/scripts/art/valdivia.mjs .cache/valdivia

and put the first three models back with `npm run landmark` if their shapes changed.

- **Google's satellite heights work here.** OpenStreetMap had a height for only 27 buildings within 4 km, and floors for about 1,030. [Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal/) fills in the rest, read by `builder/openbuildings.mjs`. At 3.45 m a floor, buildings of one to three floors typically read 0.6 m too high and taller ones 1.9 m. The average error was 2.3 m and 6.1 m. It can't see spires: the cathedral's 50 m tower reads 29 m.
- **South of the equator, give that reader a zone such as `"18 +south"`,** because those files count meters from the south.
- **Look at photos before you doubt a height.** The satellite heights read 48 m for Hotel Dreams, and the map says 75.5 m. The photos explain most of it: white ribs stand far above the roof, and the satellite can't see them.
- **The bridges are models with a `road`.** Run `node site/scripts/art/valdivia.mjs .cache/valdivia places/cl/valdivia`, then `npm run roads`. The river lies 7 to 8 m above the map's zero here, so measure it before you set a bridge's height.
- **Overture had 52,392 more houses** around the city, mostly in the neighborhoods to the south and east.
- **The river market, Torreón Los Canelos and the submarine aren't ordinary buildings on the map.** Each is a small 3D model with its OpenStreetMap id.
- **The cathedral's roof burned in January 2020.** It is drawn as in photos from before. Check whether the repaired roof looks the same.
- **Chile's exception for buildings in public places is narrow.** Article 71 F of Law 17,336 names photos and films of architecture, and drawings of monuments and statues ([Wikimedia Commons' summary](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Chile), read on December 27, 2026). So the cathedral of 1998 is a few plain sections, not a detailed model.
