# OpenCities

Real cities and national parks in 3D, for your own website or app. Free and open source, with no key and no sign-up.

Try it at [opencities.dev](https://opencities.dev).

## Quick start

```sh
npm install opencities
```

```js
import { mountCity } from "opencities";

const remove = mountCity("#city", { place: "us/chicago" });
```

The element needs a height, such as `<div id="city" style="height: 500px"></div>`. Call `remove()` to take the city away.

## React

```jsx
import { useEffect, useRef } from "react";
import { mountCity } from "opencities";

export function City({ place }) {
  const box = useRef(null);
  useEffect(() => mountCity(box.current, { place }), [place]);
  return <div ref={box} style={{ height: 500 }} />;
}
```

In Next.js, put `"use client"` at the top of that file.

## Find a place

```js
import { listPlaces } from "opencities";

const places = await listPlaces();
// [{ id: "us/new-york", name: "New York", center: [40.7598, -73.9853], ... }, ...]
```

## Control it

```js
mountCity("#city", {
  place: "us/chicago",
  onReady(city) {
    city.time("night");
    city.weather("snow");
    city.goTo([41.8789, -87.6359], 900); // latitude and longitude, then meters away
  },
  onPick(picked) {
    if (picked?.type === "building") console.log(picked.facts.name);
  },
});
```

`city` also has `zoom`, `turn`, `tilt`, `reset`, `select` and `setCamera`. Every option is described in the types.

## Good to know

- **Maps load from opencities.dev** while someone looks at them, so they need the internet. They keep getting better, so a city can look different next month.
- **Content Security Policy:** if your site has one, allow `https://opencities.dev` and `https://maps.opencities.dev` in `connect-src` and `img-src`.
- **three.js is inside,** so you don't install it, and it never clashes with a copy of your own.
- **This is an early version.** Until 1.0, a new minor version may change how it is used.

## License and credit

- **The code** is under the MIT License. Commercial use is fine.
- **The city data** is under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), because it is built on OpenStreetMap. Commercial use is fine too. **Keep the credit in the corner of the map readable.** If you publish an improved version of the data, share it under the same license.

[How to credit OpenCities](https://github.com/william-wei-zhu/opencities/blob/main/ATTRIBUTION.md) covers pictures, videos and your own viewers.

## Add your city

Anyone can add a city, a building or a fix: [github.com/william-wei-zhu/opencities](https://github.com/william-wei-zhu/opencities).
