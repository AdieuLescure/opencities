// Where the Rexburg Idaho Temple stands. The temple and its grounds both read this, so they always meet.
import { floorOf } from "./wasatch-grounds.mjs";

export const REXBURG = ["us/rexburg", [43.81091, -111.77909]];
/** The public laser scan counts from the middle height of the block, and the map from the land under the model's own spot. The walk before the east doors lies 3.95 m over the scan's zero, and this is what to add to a height from the scan. */
export const lift = () => floorOf(...REXBURG, [[38, -5], [41, -5], [41, 0], [41, 5], [44, -4], [47, 0], [44, 4]]) - 3.95;
