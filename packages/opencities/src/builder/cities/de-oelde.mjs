import { nrwWalls, wallsOnly } from "../nrw.mjs";
import { mapterhornGround } from "../portugal.mjs";

// Oelde. The state's 3D model and laser scan cover all of North Rhine-Westphalia, so another town there only needs a box of its own.
export default {
  box: [51.74, 8.0, 51.91, 8.29], outlines: nrwWalls, roof: wallsOnly, ground: (box, say) => mapterhornGround(box, say, "North Rhine-Westphalia"), whole: true, step: 16,
  groundSource: { name: "Geobasis NRW, Digitales Geländemodell (DGM1), through Mapterhorn", license: "Datenlizenz Deutschland Zero 2.0", url: "https://mapterhorn.com/attribution/", used: "Ground heights" },
  source: { name: "Geobasis NRW, 3D building models LoD2, through EUBUCCO v0.1", license: "ODbL-1.0 (EUBUCCO); Datenlizenz Deutschland Zero 2.0 (Geobasis NRW)", url: "https://doi.org/10.5281/zenodo.7225259", used: "Heights of walls of buildings that the map has no height for. The roofs on top are typical" },
};
