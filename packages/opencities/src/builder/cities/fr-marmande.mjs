import { franceGround, LIDAR } from "../france.mjs";

export default {
  // Marmande. The old town stands on a terrace over the Garonne's flood plain, and the laser scan has its bare ground. A height every 16 m keeps the edge of the terrace sharp, and wide water is leveled.
  box: [44.455, 0.105, 44.542, 0.226], ground: franceGround, groundSource: LIDAR, whole: true, calm: true, step: 16,
};
