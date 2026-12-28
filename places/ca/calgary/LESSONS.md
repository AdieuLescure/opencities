# Calgary

- **Two sources of heights are joined.** The national survey of October 2020 cuts the tops off tall towers: The Bow is 50 m too low in it. The City's own 3D models have whole towers up to about 2022, but no trees or bridges. `joined` in `builder/cities/ca-calgary.mjs` takes the City's roofs where there are any.
- **Both are shifted against OpenStreetMap in the same direction,** by 1.25 m to the west and 0.5 to 0.6 m to the north, measured on the walls of 5,014 buildings.
- **A pit in 2020 can be a tower today.** The ground there is taken from the foot of the City's model, or the tower would stand in the hole.
- **Some heights and floors on the map are plainly wrong.** `WRONG` leaves out four of them, and `KNOWN` holds the published heights of two towers from 2024 and one that the map has at almost twice its height.
- **The newest mid-size towers keep the map's number of floors,** because nobody published a height that could be opened: The Hat at 14th Street, Sunalta Heights and Nude.
- **Some crowns are missing.** The City's models leave out fins and masts, so a few towers are 10 to 25 m lower than their published height, such as Jamieson Place and Centennial Place East.
- **Unfinished towers aren't on the map:** Lincoln Tower, Imperia, Gallery First and Tenth, and the new arena, Scotia Place. Look again in 2027 and 2028.
- **The Saddledome is in its last season.** Scotia Place is planned to replace it in the fall of 2027. When it closes or comes down, take it out of the tour and choose another opening view.
- **Nobody can walk over the Peace Bridge yet.** The builder reads a path over a bridge only when it has a `name`, and this one has `bridge:name`.
- **Centre Street Bridge has two decks,** so its lower road is rightly 10 m below what the survey sees.
- **Scotsman's Hill side makes the best opening view:** the Saddledome with the skyline behind it.

The landmarks are in `buildings/` and `models/`, so they stay when the map is built again:

```sh
npm run new -- "Calgary, Alberta" --at="51.0465,-114.0655" --reach 4000 --most 44200
npm run tree-shapes -- places/ca/calgary
npm run dev
```

The map is a December 2026 snapshot. Colors, windows and the kinds of most trees are estimated.

To draw the three models again:

```sh
node site/scripts/art/calgary.mjs .cache
npm run landmark -- places/ca/calgary .cache/calgary-tower.glb --building w25719793 --at "51.04429,-114.06312" --name "Calgary Tower" --by gdilla --source "https://www.openstreetmap.org/way/25719793" --license ODbL-1.0
npm run landmark -- places/ca/calgary .cache/saddledome.glb --building w4397328 --at "51.0374,-114.051986" --name "Scotiabank Saddledome" --by gdilla --source "https://www.openstreetmap.org/way/4397328" --license ODbL-1.0
npm run landmark -- places/ca/calgary .cache/peace-bridge.glb --building w1313657677 --at "51.053945,-114.078951" --name "Peace Bridge" --by gdilla --source "https://www.openstreetmap.org/way/1313657677" --license ODbL-1.0 --open
```
