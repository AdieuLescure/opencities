# What Oxford taught us

- **A college is ranges around courts.** `site/scripts/art/college-kit.mjs` takes the outlines of a college's staircases from the map, joins them, finds each pitched roof in the laser scan and draws walls, windows, battlements, chimneys and dormers for a style such as `tudor`, `georgian` or `hall`. It suits any place built around courtyards. Cambridge uses it too.
- **Churches need a different kit.** `church-kit.mjs` builds them from boxes in the church's own frame: nave, aisles, chancel, transepts and apse, with a tower. Read the sizes off a grid of scan heights in that frame.
- **Mapped outlines and the scan can be a meter or two apart here.** The college kit looks for the step between them by itself. When you read a church by hand, compare the outline's edges with the scan's first.
- **The low city is drawn as one level.** It differs by about 9 m from the castle to St Giles', and evening it out keeps college lawns and paths sharp. A college on a slope then stands on its higher ground, so `oxford.mjs` measures the ground around each one.
- **Which old house is stone is a guess.** The list of protected buildings says where they are, not what they are made of. Colleges and churches are painted as limestone, and houses in the old streets as limestone or plaster.
- **To change a building,** edit `site/scripts/art/oxford-*.mjs` and run it with `places/gb/oxford` and the building's short name. After adding a map id, add its outline to `oxford.json`.
- **Some recent buildings are left plain on purpose,** such as the Weston Library and Nuffield College, because the United Kingdom's exception for buildings in public places doesn't name 3D models.
