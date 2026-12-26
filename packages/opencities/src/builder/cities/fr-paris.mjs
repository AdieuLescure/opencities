import { shapeOf } from "../../engine/tree-shapes.mjs";
import { getJson, RECENT } from "../net.mjs";

export default {
  box: [48.81, 2.22, 48.91, 2.47],
  // Blue enamel plates with the street's name, on corners. The Marais first.
  plates: {
    area: [48.853, 2.352, 48.866, 2.369],
    source: { name: "Ville de Paris, Dénominations des emprises des voies actuelles", license: "ODbL-1.0", url: "https://opendata.paris.fr/explore/dataset/denominations-emprises-voies-actuelles/", used: "Names of streets on the plates at corners" },
    /** Every street with its official name, and its ground as polygons of [lon, lat]. */
    async read([s, w, n, e]) {
      const rows = await getJson(`https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/denominations-emprises-voies-actuelles/exports/json?${new URLSearchParams({ select: "typo_min,geo_shape", where: `in_bbox(geo_shape,${s},${w},${n},${e})` })}`, { maxAge: RECENT });
      return rows.filter((r) => r.typo_min && r.geo_shape).map(({ typo_min: name, geo_shape: { geometry: g } }) => ({ name: name[0].toLocaleUpperCase("fr") + name.slice(1), areas: g.type === "Polygon" ? [g.coordinates] : g.coordinates }));
    },
  },
  trees: {
    source: { name: "Ville de Paris, Les arbres", license: "ODbL-1.0", url: "https://opendata.paris.fr/explore/dataset/les-arbres/", used: "Positions, heights and species of trees" },
    async read([s, w, n, e]) {
      const rows = await getJson(`https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/les-arbres/exports/json?${new URLSearchParams({ select: "geo_point_2d,hauteurenm,genre,espece,varieteoucultivar", where: `in_bbox(geo_point_2d,${s},${w},${n},${e})` })}`);
      // A few heights are typing mistakes, and new trees often have none.
      return rows.filter((r) => r.geo_point_2d).map((r) => ({ lon: r.geo_point_2d.lon, lat: r.geo_point_2d.lat, tall: r.hauteurenm > 1 && r.hauteurenm <= 35 ? Math.max(3, r.hauteurenm) : 6, shape: shapeOf([r.genre, r.espece, r.varieteoucultivar].filter(Boolean).join(" ")) }));
    },
  },
};
