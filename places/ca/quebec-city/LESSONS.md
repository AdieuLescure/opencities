# Quebec City

- **The province's scan is eight years newer than the national one.** Canada's mosaic has the survey of June 2017 here. The province lists every square of every survey in an [index](https://diffusion.mern.gouv.qc.ca/diffusion/RGQ/Lidar/_Index/Index_lidar_GPKG.zip), and `builder/quebec.mjs` reads the one of June 2025. Other towns in the province only need its folder, their zone and their own `moved`.
- **The first build downloads about 5 GB** from a slow server, which takes 15 to 25 minutes. Only a grid of 290 MB stays in `.cache`, so the next build takes under a minute. If you change `moved` or `area`, it reads everything again.
- **OpenStreetMap lacks about three homes in ten here.** The City's own outlines fill them in, and Overture's do in Lévis. Where the scan saw nothing stand, there is no house.
- **Finer ground costs a freeze.** With a height every 10 m, the longest freeze on a first visit was 0.19 s of the 0.2 s allowed. With one every 16 m it is about 0.1 s, and the cliff still follows the scan to about 0.6 m.
- **33 of the 188 bridges stand 3 to 7 m off the scan,** mostly the Autoroute Dufferin-Montmorency and its ramps, because the builder estimates how high a bridge is.

To build the map again:

```sh
npm run new -- "Quebec City, Quebec" --name "Quebec City" --at="46.8135,-71.2165" --reach 4000 --most 44200
npm run tree-shapes -- places/ca/quebec-city
npm run dev
```

The map is a December 2026 snapshot. Colors, windows and the kinds of trees that the City doesn't list are estimated.
