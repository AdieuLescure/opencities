# Lessons from Bristol

- **The gorge needs a height every 10 m.** The Avon Gorge falls about 80 m in 100 m. With `mountains: true` and `step: 10` in `builder/cities/gb-bristol.mjs`, the cliffs, the Downs and the bridge's two ends stand at the heights in the laser scan.
- **After `npm run new`, run the scripts in this order,** all in `site/scripts/art/`: `avon-gorge.mjs`, `clifton-bridge.mjs`, then `npm run roads`, then `bristol.mjs` and `cabot-tower.mjs`.
- **A cliff can be a 3D model.** The site only draws steep rock over an aerial photo, and Bristol has none. So `avon-gorge.mjs` makes St Vincent's Rocks from the 1 m laser scan, as two models: one north of the bridge and one south of it.
    - It lowers the map's own ground under each cliff just enough to hide it. Without a lowest height for every grid point, the ground shows spikes at the cliff's foot.
    - The scan holds treetops, and the bridge itself. Leave out a strip under the bridge, or its deck turns into a hedge.
    - Color the rock by its slope and by tilted beds, in dull grays with a little pink. The `stone` surface made it too bright.
    - The Leigh Woods side is covered in trees, so it stays plain ground.
- **The Portway runs under a covered gallery south of the bridge.** The map leaves that stretch out as a tunnel, which looked like a gap in the road. The south cliff's model holds the gallery and its road.
- **The Suspension Bridge isn't level.** In the scan the road climbs from 79.95 m above the sea at the Leigh Woods end to 80.95 m at the Clifton end, and the towers' tops are 1 m apart too. `site/scripts/art/clifton-bridge.mjs` holds the measurements. The map's own road under it is a slab 1.4 m thick, so dark panels cover its sides, and the white ironwork stands out.
- **The other landmarks are drawn by `bristol.mjs` and `cabot-tower.mjs`.** Change those files and run them, not the files in `buildings/` and `models/`.
- **The scan is older than some towers.** Castle Park View and others show as empty ground in it, so their heights come from OpenStreetMap.
- **Spires come out short in the scan.** The laser rarely meets the very top. It gives 77.7 m at St Mary Redcliffe, and the published height to the weathervane is 84 m. Often a height of 89 m is quoted, but it counts the foundations.
- **The map's height for the Wills Memorial Building is wrong.** It says 15 m, and the tower is 65.5 m in the scan.
- **Half the city is terraces.** The map holds 150,000 buildings, and a map can draw 44,200 shapes. `joins: true` joins small houses into blocks, so no street is empty.
