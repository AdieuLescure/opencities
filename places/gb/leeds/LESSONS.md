# What Leeds taught us

- **How it was built:** `npm run new -- "Leeds, England" --at "53.8030,-1.5480" --reach 5000 --extract .cache/Leeds.osm.pbf`, with the Leeds extract from [BBBike](https://download.bbbike.org/osm/bbbike/Leeds/). Afterward set `osm` in `place.json` back to `relation/118362` and run `npm run border -- places/gb/leeds`, because the name alone finds only a point.
- **The shapes come from scripts** in `site/scripts/art/`, whose names start with `leeds-`. Change a script and run it with `places/gb/leeds`, instead of editing its files in `models/`.
- **The scan is from 30 December 2019.** Triangle Yard, Threadworks and Tribeka are newer, so their heights are published ones and their steps are guesses.
- **Cirrus Point, the tallest tower in Leeds, is missing.** It opened in October 2026 on the old Arena Point plot, and OpenStreetMap only has a building site there. Once someone maps it, build the city again and it appears.
- **Lists of tall buildings say too much here.** The laser found K2 63 m above the street and not 74, West Riding House 67 and not 80, Park Plaza 65 and not 77, and Opal Tower 73 and not 90. The files in `buildings/` follow the laser.
- **The station had no roof.** Mappers drew it as `building=roof`, which the builder leaves out, so the middle of the city had an empty field. It is a model now.
- **The laser sees trees where there are none:** along the ruined walls of Kirkstall Abbey and the edges of the stands at Elland Road and Headingley. `builder/cities/gb-leeds.mjs` leaves those spots out.
- **Ideas for later:** Kirkgate Market, the arcades, Headingley (a plain bowl beside a plain rugby ground), the First Direct Arena and Temple Works are still plain.
