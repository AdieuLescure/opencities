# Lessons from Córdoba

To rebuild, download [the map of the whole country](https://download.geofabrik.de/south-america/argentina.html), then run

    npm run new -- "Córdoba, Córdoba, Argentina" --name "Córdoba" --at="-31.4167,-64.1834" --reach 12000 --most 34000 --extract .cache/argentina.osm.pbf
    node site/scripts/art/cordoba.mjs places/ar/cordoba

- **Draw the landmarks and the grounds after every build,** because `npm run new` writes over them.
- **OpenStreetMap has few of its buildings:** about 23,000. Overture adds about 690,000 outlines, and Google's satellite heights cover the whole city with the list `95_EPSG_32720_2023_06_30.json`, zone 20. Nobody has compared those with known heights here yet.
- **A wide city of houses that stand apart is heavy.** The whole city first took 298 MB of shapes, over the limit of 250. Its houses joined into 177,000 blocks, against 67,000 for about as many houses in Buenos Aires. `lighter` in `builder/cities/ar-cordoba.mjs` lets outlines stray 6 m more and drops blocks under 40 m², which are about 1% of the built ground.
- **Farmland can weigh more than houses save.** WorldCover sees farms all around the city, and the usual plots of 45 by 22 m made 155,000 of them, 3 MB of the download. The fields here are large, so `plot` in `greenery` makes them 150 by 90 m. That size is typical, not measured.
- **The province's open data can't be used.** IDECOR publishes blocks and parcels under [CC BY-SA 4.0](https://www.idecor.gob.ar/terminos-y-condiciones/), which asks for the same license, and this map is under the ODbL. We found no license on the city's own data portal.
- **Football is a sensitive subject here, so every ground gets the same.** `site/scripts/art/football-grounds.mjs` draws the nine grounds that the map calls a stadium in one plain gray way, without club colors or badges, and none is on the tour. To add detail to one, add it to all.
- **Faro del Bicentenario opened in 2011,** and its designer's rights last. It stays a plain round column with a mast. Please don't add its turning shape.
- **Look for homes with a person's name after every build.** Four buildings are in `private` in `place.json`, one of them for a joke.
