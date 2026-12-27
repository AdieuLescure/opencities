# Lessons from Geisenfeld

- **Measure a front on an ordinary photo.** Fit the photo's camera to corners and ridges from the state's 3D model (LoD2), then straighten each front with it. Rendering the finished sections from the same camera, beside the photo, shows mistakes at once.
- **Some photos have straightened verticals.** Their camera fits only with a vertical shift.
- **On a sloping square, a building's zero is not the street.** It is the average ground under every corner of the sections without a `base`. A section with a small `base` leaves the wall below it plain, so give doors no `base`, and work out the zero again after adding any.
