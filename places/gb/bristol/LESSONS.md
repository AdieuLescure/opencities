# Lessons from Bristol

- **The gorge needs a height every 10 m.** The Avon Gorge falls about 80 m in 100 m. With `mountains: true` and `step: 10` in `builder/cities/gb-bristol.mjs`, the cliffs, the Downs and the bridge's two ends stand at the heights in the laser scan.
- **The cliffs have no rock on them yet.** Steep rock is only drawn over an aerial photo, and Bristol has none, so its cliffs show plain ground.
- **The Suspension Bridge isn't level.** In the scan the road climbs from 79.95 m above the sea at the Leigh Woods end to 80.95 m at the Clifton end, and the towers' tops are 1 m apart too. `site/scripts/art/clifton-bridge.mjs` holds the measurements. Run it again after `npm run new`, and then `npm run roads`.
- **The other landmarks are drawn by `site/scripts/art/bristol.mjs`.** Change that file and run it, not the files in `buildings/`.
- **The scan is older than some towers.** Castle Park View and others show as empty ground in it, so their heights come from OpenStreetMap.
- **Spires come out short in the scan.** The laser rarely meets the very top. It gives 77.7 m at St Mary Redcliffe, and the published height to the weathervane is 84 m. Often a height of 89 m is quoted, but it counts the foundations.
- **The map's height for the Wills Memorial Building is wrong.** It says 15 m, and the tower is 65.5 m in the scan.
- **Half the city is terraces.** The map holds 150,000 buildings, and a map can draw 44,200 shapes. `joins: true` joins small houses into blocks, so no street is empty.
