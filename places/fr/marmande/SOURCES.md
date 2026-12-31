# Where this map comes from

Built on 2026-12-30. Each checksum covers all files of a line, in order of their own checksums, so a later build can tell whether a source changed.

| Source | Files | MB | Read or as of | SHA-256, first 16 digits |
|---|---:|---:|---|---|
| BDTOPO_V3:batiment | 59 | 76.0 | 2026-12-30 | `0c0559b88afe6e12` |
| BDTOPO_V3:construction_lineaire | 1 | 0.1 | 2026-12-30 | `9ea648a7662a8925` |
| BDTOPO_V3:departement | 1 | 1.6 | 2026-12-30 | `653c90da98e75063` |
| BDTOPO_V3:ligne_electrique | 1 | 0.0 | 2026-12-30 | `65116e9e6a1499a8` |
| BDTOPO_V3:pylone | 1 | 0.1 | 2026-12-30 | `4afed896a928e2f7` |
| BDTOPO_V3:troncon_de_route | 4 | 54.5 | 2026-12-30 | `3d86628abb2f4c11` |
| BDTOPO_V3:troncon_hydrographique | 1 | 0.4 | 2026-12-30 | `557e65e2b39991dd` |
| CADASTRALPARCELS.PARCELLAIRE_EXPRESS:batiment | 5 | 9.0 | 2026-12-30 | `30c3ed6e6587b545` |
| CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle | 4 | 11.8 | 2026-12-30 | `4e8f2aee22e5e5b1` |
| Enedis, 2vyjth8a7xr8m7ejxjjw-g5s | 1 | 0.1 | 2026-12-30 | `7c439c9ccf04868c` |
| Enedis, hxx7-ja0txok7ipb5tgsz4kv | 1 | 0.1 | 2026-12-30 | `0aa96f1fe59bdd16` |
| Enedis, position-geographique-des-poteaux-hta-et-bt | 1 | 0.2 | 2026-12-30 | `ba3fec94b5f3d018` |
| Enedis, poste-electrique | 1 | 0.0 | 2026-12-30 | `7ceb31902dfe0c69` |
| Enedis, reseau-bt | 1 | 0.4 | 2026-12-30 | `4d1b5ea8d9054fc3` |
| Enedis, reseau-hta | 1 | 0.0 | 2026-12-30 | `8473f1b4efc76679` |
| IGNF_LIDAR-HD_CLASS | 125 | 29.0 | 2026-12-30 | `b1d76d2c08905a9e` |
| IGNF_LIDAR-HD_MNS | 125 | 800.0 | 2026-12-30 | `7de3cf045cd9da20` |
| IGNF_LIDAR-HD_MNT | 37 | 448.0 | 2026-12-30 | `47c5d6f4aaeb3a22` |
| IGNF_RPG_SURFACES-NON-AGRICOLES_2025:surfaces_non_agricoles_autres_elements | 1 | 0.3 | 2026-12-30 | `3448a8a5b2624ea2` |
| ORTHOIMAGERY.ORTHOPHOTOS | 100 | 15.3 | 2026-12-30 | `7ae78b2764c059b8` |
| ORTHOIMAGERY.ORTHOPHOTOS.IRC | 41 | 17.9 | 2026-12-30 | `e53b139a64fcec7e` |
| OpenStreetMap Nominatim, name and border | 2 | 0.0 | 2026-12-30 | `5269476b317f575d` |
| OpenStreetMap, saved by osm-pack.mjs | 1 | 4.4 | 2026-12-23 | `1d00ed17c5816499` |
| RPG.LATEST:parcelles_graphiques | 1 | 1.2 | 2026-12-30 | `166e9ee6aff5d3fd` |
| Terrarium elevation tiles (far ground) | 12 | 1.1 | 2026-12-30 | `370561e89f10c60e` |
| ign_rge_alti_wld | 8 | 0.0 | 2026-12-30 | `9be2cdf2a94a8aba` |

## Build it again

```bash
node packages/opencities/src/builder/osm-pack.mjs places/fr/marmande .cache/osm-marmande.json.gz
npm run new -- "Marmande" --at "44.505,0.177" --reach 3800 --extract .cache/osm-marmande.json.gz
node packages/opencities/src/builder/france-relief.mjs places/fr/marmande
node packages/opencities/src/builder/france-paving.mjs places/fr/marmande --extract .cache/osm-marmande.json.gz
node packages/opencities/src/builder/france-country.mjs places/fr/marmande
npm run truth -- places/fr/marmande
```

To get this very map, skip the first line and use the saved `osm-marmande.json.gz`. The relief and the country need 7-Zip. Put `"solo": true` back in `place.json` after the second. Behind a proxy, set `NODE_USE_ENV_PROXY=1`.

## Inside the Jacques Ladévèze sports hall

The size of the playing area, the height under the trusses, the wooden floor, the number of seats and the year come from the [register of sports facilities](https://repertoire-equipements-sportifs.fr/france/nouvelle-aquitaine/lot-et-garonne/47157/marmande/complexe-sportif-jacques-ladeveze/salle-multisports/e002i471570014.html), read on 2026-12-31. The bays, windows and slope come from IGN's laser scan. Photos of the inside, shown by the maintainer, gave the proportions and colors. No picture was copied.
