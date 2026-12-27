# What we learned building Paris

## Ground

- **The world's heights count roofs as ground.** Paris lay 8 m too high on average, and the quays of the Seine rose and fell by up to 12 m between the houses and the river. The ground now comes from the national laser scan (IGN, LiDAR HD).
- **A quay needs a finer ground than the rest.** It drops 5 to 10 m to the river within a few meters, so a height every 32 m, or even every 16 m, tilts the road beside it. `site/scripts/art/seine-ground.mjs` adds squares with a height every 4 m along the streets by the river.
- **The bare ground of the scan has no bridges, and lacks part of the street behind each one.** The script gives those streets the height that the surface scan shows where the bridge starts. Otherwise there is a dip in front of every bridge.
- **Make it again in this order:** `seine-ground.mjs`, then `npm run roads`, then `npm run trains`, each with `--extract` and a map file of Paris from BBBike. After them come the scripts of whatever stands on the ground.
- **Count the bridges before and after `npm run roads`,** and look at the river from above. Bridges closed to cars, such as the Pont des Arts and the Pont d'Iéna, are the easiest to lose.
- **A scan from above sees the metro, not the path below it.** On the Pont de Bir-Hakeim that path stood 7 m too high. `npm run roads` now gives a bridge that the map calls `covered` the height of the roads beside it.
- **Bare ground shows the railway cuttings.** Streets over the tracks of the Gare du Nord and the Gare Saint-Lazare dipped into them, because their bridges looked no higher than the street. `bridges` in the city's file gives every bridge the height that the scan saw.
