# Lessons from Kyoto

- **The country's aerial photo has seams here.** Five flights of different colors meet in straight lines across the city and its hills. One clear satellite day gives the color now, and the aerial photo adds only the fine detail. An airplane crossed that day, so a second day fills in that spot. `builder/kyoto.mjs` does both.
- **Mappers drew nearly every house.** With 298,000 outlines and room for 44,200, five in six houses were missing at first, and the old quarters looked like parks. `joins: true` turns the small ones into blocks.
- **Tiled roofs need a height limit.** Low houses have dark tiled gables, but a concrete block of flats is flat. `smoked` in `builder/kyoto.mjs` gives a gable or a hipped roof only to plain buildings from 3.5 to 11 m tall, and to halls of temples and shrines at any height. The joined blocks stay flat.
- **The city's 3D model is detailed only downtown.** To-ji, Nijo Castle, Kyoto Tower and both Hongan-ji temples have measured roofs. Kiyomizu-dera and Fushimi Inari have only a height, and Kinkaku-ji isn't in it at all, so photos had to help.
- **A pagoda's measured height leaves out its spire.** The city measured 28.7 m for Yasaka Pagoda, and it is 46 m tall. Keep the map's height for these.
- **Kinkaku-ji is mapped as 87 thin sections.** Joined blocks of them stood in the way of its model. The model names every section in `replaces`, and the map was built again with the model in place.
- **Kiyomizu-dera's model counts from the hall's floor.** Its south half and the stage stand on posts that go 16 m below that, so they always reach the slope.
- **The ground survey ends at the city's border.** The builder reads a gap in it as water, so the hills in the east dropped 300 m, and the shadows of the trees along that cliff stood in the sky as gray stripes. `filled` puts the world's heights there and mixes the two along the seam.
- **Measured heights of small halls catch the treetops.** A shed of 40 m² at Kiyomizu-dera came out 20 m tall. `plausible` leaves such heights out inside the temple grounds, and the builder's estimate takes over.
- **Mappers call some Buddhist halls shrines.** Kiyomizu-dera's main hall was one, and its card said so. `smoked` calls them temples.
