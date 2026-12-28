# El Molino and the streets of Poble-sec

Original geometry by enmarc4, MIT. The generator is [poble-sec.mjs](../../../site/scripts/art/poble-sec.mjs). All references checked on 2026-12-28.

[OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The Barcelona scene provides ground levels, outlines and estimated heights for [Salvà](https://www.openstreetmap.org/relation/17519386) and [Poeta Cabanyes](https://www.openstreetmap.org/way/1278065071). The [local extract](https://api.openstreetmap.org/api/0.6/map?bbox=2.1655,41.3739,2.1679,41.3752) gives the [eight levels and footprint of El Molino](https://www.openstreetmap.org/way/1276469501), [entrance](https://www.openstreetmap.org/node/11850651866), [square](https://www.openstreetmap.org/way/136363076), [drinking fountain](https://www.openstreetmap.org/node/5001908962) and cycle parking for [ten](https://www.openstreetmap.org/node/6933487706) and [eight](https://www.openstreetmap.org/node/13250811821) bicycles. The paving is simplified. Furniture design and the spacing of individual stands are estimates.

The [description of the renovation](https://ca.wikipedia.org/wiki/El_Molino) gives the six-meter setback. The total height is estimated from the map's eight levels. The following Wikimedia Commons photos (CC BY-SA 4.0) informed estimates of proportions and colors. No photograph is bundled.

- [Enric, El Molino and Plaça de la Bella Dorita](https://commons.wikimedia.org/wiki/File:755_El_Molino,_c._Vila_i_Vil%C3%A0_99_-_pl._Bella_Dorita_(Barcelona).jpg) for the entrance, mill and vertical fins.
- [Superspritz, El Molino at dusk](https://commons.wikimedia.org/wiki/File:El_Molino_Fa%C3%A7ana_2025.jpg) for the light strips and sign.
- [Clemens Schmillen, Carrer del Poeta Cabanyes](https://commons.wikimedia.org/wiki/File:Carrer_del_Poeta_Cabanyes.jpg) for typical balcony railings and openings. Individual bay counts, colors and shopfronts on both streets are approximations, using the local palette.

## Carrer de Salvà

The [street generator](../../../site/scripts/art/salva.mjs) uses the original Barcelona scene after the four Poble-sec landmarks above. It casts short lines across both sides of the street at quarter-meter intervals, keeps the nearest parallel walls and rebuilds all parts of the selected buildings. The first corner by the square is already present. The five rows retain each building's map identifier and follow the slope of the local terrain.

The [OpenStreetMap extract](https://api.openstreetmap.org/api/0.6/map?bbox=2.1641,41.3705,2.1672,41.3752) was checked on 2026-12-28. From Avinguda del Paral·lel to Passeig de l'Exposició the route follows [the plaza](https://www.openstreetmap.org/way/753508661), [the lower street](https://www.openstreetmap.org/way/895304295), [the Blai crossing](https://www.openstreetmap.org/way/753508662), [the bend at Elkano](https://www.openstreetmap.org/way/241873466), [the upper street](https://www.openstreetmap.org/way/886633774) and [the steps](https://www.openstreetmap.org/way/753439997). OpenStreetMap contributors, ODbL.

The map supplies the footprints and building heights, including floor-based estimates. Facade materials, window spacing, railings, shutters and openings are interpretations of the local street type shown in the Poeta Cabanyes reference above. The upper flight and handrail are mapped. Step count, width, finish and rail geometry are estimates from the terrain. Original model code by enmarc4, MIT.

The [street survey](../../../site/scripts/art/salva.json) derives from the same OSM extract. Each address records its number, node ID and coordinates in the local half-meter grid. The missing outlines have their OSM IDs, floor counts and simplified rings in that grid. They include [number 13](https://www.openstreetmap.org/relation/17519377), tagged as ruins but with a four-level outline. The model estimates its volume from that outline following a local report of a building in the gap near [17](https://www.openstreetmap.org/node/11850651876) and [19](https://www.openstreetmap.org/node/11850651708). Its current condition is unverified. Five more outlines restore gaps uphill.

Address points are projected onto the nearest frontage. Shop IDs select existing OpenStreetMap entries from street.json for ground-floor treatments. Locations of individual doors, shop bays, colors, glazing and awnings are approximate. Businesses may have changed.
