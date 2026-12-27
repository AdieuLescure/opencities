# What we learned building Kalasin

- **All five landmarks are simple shapes.** The hall of Wat Klang was made larger after 1937, and no page gives the year of the other four.
- **No open pictures of the town's landmarks were found.** The heights, roofs, colors and fronts are guesses. The footprints are real. Photos under an open license would help this map the most.
- **A temple can be only a spot on OpenStreetMap.** The hall of Wat Klang stands on the Overture outline around that spot. The model takes the place of that outline, so nothing stands there twice.
- **Some landmarks stand too close together for the tour.** The founder's monument and the city pillar shrine are 154 and 183 m from Wat Klang, and the tour needs more than 200 m, so they aren't on it.
- **A town can come in with its province's Wikidata number.** The town is Q1012635, and Q382144 is the province. Check `wikidata` in `place.json` after every build.
