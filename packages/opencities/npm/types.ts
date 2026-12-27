// What the npm package promises. build.mjs turns this file into its index.d.ts, and checks it against the engine.
/** A spot on Earth, in degrees. */
export type LatLon = [lat: number, lon: number];
/** One of the places on OpenCities. */
export type PlaceSummary = {
  /** What `mountCity` takes, such as "us/chicago". */
  id: string;
  name: string;
  /** Its state or province. */
  region?: string;
  kind?: string;
  center: LatLon;
  /** How many buildings its map has. */
  buildings: number | null;
};
/** What the open map says about a building. */
export type BuildingFacts = { name?: string; height?: number; year?: string; architect?: string; use?: string; website?: string; wikidata?: string };
/** What someone clicked: a building, a business, or a peak or waterfall in a park. */
export type Picked =
  | { type: "building"; /** Its OpenStreetMap id, such as "w123". */ id: string; facts: BuildingFacts; at: LatLon }
  | { type: "business"; business: { id: string; name: string; category: string; at: LatLon; website: string } }
  | { type: "sight"; id: string; sight: { kind: string; name: string; at: LatLon } };
export type Camera = {
  at: LatLon;
  /** Degrees clockwise from north. */
  facing: number;
  /** Angle above the ground, in radians. */
  rise: number;
  /** Meters from the spot it looks at. */
  distance: number;
  /** Elevation to look at, in meters. The view follows the ground without it. */
  height?: number;
};
/** The controls that `onReady` gives you. */
export type City = {
  /** Multiplies the distance of the camera, so 0.8 comes closer. */
  zoom(by: number): void;
  /** Turns the view by an eighth of a circle. */
  turn(): void;
  /** Steps between low, middle and high views. */
  tilt(): void;
  /** Goes back to the opening view. */
  reset(): void;
  /** Flies to a spot, from this many meters away. 800 when left out. */
  goTo(at: LatLon, distance?: number): void;
  /** Moves the camera at once, without a flight. */
  setCamera(camera: Camera): void;
  /** Highlights a building by its OpenStreetMap id and flies to it. Null lets go of it. */
  select(building: string | null): void;
  time(time: "sunrise" | "noon" | "afternoon" | "sunset" | "night"): void;
  weather(weather: "rain" | "snow" | null): void;
};
export type Options = {
  /** Such as "us/chicago". `listPlaces` has them all. */
  place: string;
  /** Where the place folders are, if you serve your own copy. */
  base?: string;
  /** Where the view opens. Each place has a view of its own. */
  camera?: Camera;
  /** What screen readers call the map. */
  label?: string;
  onReady?: (city: City) => void;
  /** Someone clicked something, or let go of it, which gives null. */
  onPick?: (picked: Picked | null) => void;
  onError?: (error: Error) => void;
};
/** Puts a 3D city inside an element that has a height. Returns a function that removes it. Keep the credit in its corner readable: the data's license requires it. */
export type MountCity = (target: string | HTMLElement, options: Options) => () => void;
/** Every place on OpenCities. */
export type ListPlaces = (options?: { base?: string }) => Promise<PlaceSummary[]>;
