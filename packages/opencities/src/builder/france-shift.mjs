// IGN's vector maps don't all lie on its own laser scan. In a city with `align`, `shiftsOf` in `france-align.mjs` measures how far each is off, and every builder then reads them where they belong.
import { METERS } from "./geo.mjs";
import { getJson } from "./net.mjs";

let shifts = null;
/** Takes what `shiftsOf` measured around a center, or null for a place whose maps stay as they are. */
export const layOnScan = (measured, center) => { shifts = measured && { ...measured, center }; };

/** The layers that were measured. Pylons and small bridges show too little in the scan, streams follow the ground, and electric poles lie right already. */
const HOW = {
  "BDTOPO_V3:batiment": (f) => shifts.building(f),
  "BDTOPO_V3:troncon_de_route": () => () => shifts.streets,
  "CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle": () => shifts.land,
};
/** The features of a layer, moved by what is usual around each, so none changes its shape. A street moves like all the others. */
export function laid(layer, features) {
  const how = HOW[layer];
  if (!shifts || !how) return features;
  const [lat, lon] = shifts.center, kx = METERS * Math.cos((lat * Math.PI) / 180);
  return features.map((f) => {
    let first = f.geometry?.coordinates;
    while (Array.isArray(first?.[0])) first = first[0];
    if (!first) return f;
    const [dx, dy] = how(f)((first[0] - lon) * kx, (first[1] - lat) * METERS), go = (c) => (Array.isArray(c[0]) ? c.map(go) : [c[0] + dx / kx, c[1] + dy / METERS, ...c.slice(2)]);
    return { ...f, geometry: { ...f.geometry, coordinates: go(f.geometry.coordinates) } };
  });
}

/** What a layer has in a box. In a city with `align` it lies on the laser scan already, except with `raw`. */
export const wfs = async (layer, [s, w, n, e], maxAge, raw) => {
  const out = [];
  for (let from = 0; ; from += 5000) {
    const { features } = await getJson(`https://data.geopf.fr/wfs/ows?${new URLSearchParams({ SERVICE: "WFS", VERSION: "2.0.0", REQUEST: "GetFeature", TYPENAMES: layer, OUTPUTFORMAT: "application/json", SRSNAME: "EPSG:4326", COUNT: 5000, STARTINDEX: from, BBOX: `${s},${w},${n},${e},urn:ogc:def:crs:EPSG::4326` })}`, { maxAge });
    out.push(...features);
    if (features.length < 5000) return raw ? out : laid(layer, out);
  }
};
