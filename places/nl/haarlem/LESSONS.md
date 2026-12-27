# What we learned building Haarlem

## Data

- **The roofs come from the reader made for Amsterdam.** `builder/netherlands.mjs` reads 3DBAG for any Dutch town with a `box` in `builder/cities/`, and `nl-haarlem.mjs` is that file here. Read Amsterdam's `LESSONS.md` for how it matches buildings, trees and boats.
- **Nearly every building has a recorded height.** Its 94 files matched 109,114 of the 113,012 buildings in the area. Of the 44,200 drawn, 43,759 have a recorded height, 7 come from their floors and 434 are estimated.
- **The hills in the west are real.** The map has 31 m of relief, because the dunes near Overveen begin at its western edge.
- **335 boats lie on the map.** 309 of them were measured above the water, 3.1 m high in the middle, and the rest get that height.
- **Check slim towers against the scan.** The map drew the KPN-toren in the Waarderpolder as one thick block of 149 m, and a chimney east of the old town as a block of 7 by 7 m. `buildings/w106057791.json` and `buildings/w265190794.json` draw their real stages.
- **The box stops short of Amsterdam's.** Haarlem's data is read west of 4.72° and Amsterdam's east of 4.73°, and the two maps don't touch.
- **Building again takes the models off.** After `npm run new`, run `node site/scripts/art/haarlem.mjs FOLDER` once more.

## Landmarks

- **Two churches are named after Saint Bavo.** The Grote Kerk on the Grote Markt is the old one with the slim tower. The Cathedral of Saint Bavo, with the green dome, stands on the Leidsevaart, 1.1 km to the southwest. The map's names are close to each other, so the landmarks here say "Grote Kerk" and "Cathedral of Saint Bavo".
- **Measure in the building's own axes.** Each model's plan is read from AHN4 after turning the grid until the walls run straight. The area that is still above each height gives the radius of a tower or a dome, one step at a time. That is where the curve of the cathedral's dome and the stages of the Grote Kerk's tower come from.
- **The scan loses thin points.** It stops at 68.8 m on the Grote Kerk and at 60.1 m on the cathedral. The last meters come from books:
  - Grote Kerk: 74 m above the Grote Markt, by T.H. von der Dunk in [Het Grote Bavoboek](https://api.boekenbank.be/sample_content/9789/462/584/9789462584198_67bc6eeb4797f.pdf), page 11 of the sample. The [CTBUH](https://www.skyscrapercenter.com/building/grote-of-sint-bavokerk/12615) says 75 m.
  - Cathedral of Saint Bavo: 64 m with the cross, in [an article from the yearbook of Haarlem's history society](https://koepelkathedraal.nl/wp-content/uploads/2020/06/07-JbHlm14-Eggenkamp-gecomprimeerd.pdf), page 18 of the file.
  - De Adriaan: the stage at 12.7 m, the sails 24.3 m across and their top at 37 m, in [the mill's own tour guide](https://www.molenadriaan.nl/wp-content/uploads/2017/05/Tourguide-English.pdf), page 30.
  - All three were read on December 27, 2026. The Amsterdamse Poort and the station have no published height that we found, so theirs are from the scan alone.
- **Sails move, so the scan can't be copied.** On the day of the flight the sails of De Adriaan faced northeast. In the model they face southwest, over the Spaarne, as in most photos.
- **The station's roofs are shallow curves, not flat blocks.** Cross-sections of the scan every few meters show two round roofs with a flat one between them, one higher part in the west, and a long platform roof that bends with the tracks at both ends.
- **Photos we compared with,** all from Wikimedia Commons: the Grote Kerk by [OnwardToThePast](https://commons.wikimedia.org/wiki/File:De_grotendeels_lege_Grote_Markt_in_Haarlem_tijdens_de_coronacrisis_met_rechts_de_Grote_of_Sint-Bavokerk_(2022).jpg) (CC BY 4.0), [Fc3003](https://commons.wikimedia.org/wiki/File:De_Grote_of_St._Bavokerk_te_Haarlem.jpg) (CC BY-SA 3.0 nl) and [Gerard Dukker, RCE](https://commons.wikimedia.org/wiki/File:Exterieur_OVERZICHT_WESTGEVEL_-_Haarlem_-_20309098_-_RCE.jpg) (CC BY-SA 4.0); De Adriaan by [Joana Kruse](https://commons.wikimedia.org/wiki/File:De_Adriaan_-_Haarlem.jpg) (CC BY-SA 4.0), [Rudolphous](https://commons.wikimedia.org/wiki/File:Haarlem_-_Molen_De_Adriaan_en_omgeving.JPG) (CC BY-SA 3.0 nl) and [Huhu Uet](https://commons.wikimedia.org/wiki/File:De_Adriaan_Haarlem_01.jpg) (CC BY 3.0); the Amsterdamse Poort by [Spudgun67](https://commons.wikimedia.org/wiki/File:Amsterdamse_Poort_2011_BS_Amsterdam_Netherlands.jpg) (CC BY-SA 4.0) and [Edi Weissman](https://commons.wikimedia.org/wiki/File:Amsterdamse_Poort_Haarlem.jpeg) (CC BY-SA 2.0); the Cathedral of Saint Bavo by [Zairon](https://commons.wikimedia.org/wiki/File:Haarlem_Kathedraal_Sint_Bavo_05.jpg) (CC BY-SA 4.0) and [Ludvig14](https://commons.wikimedia.org/wiki/File:Haarlem_CathedralStBavo1.JPG) (CC BY-SA 3.0); the station by [Marcelmulder68](https://commons.wikimedia.org/wiki/File:Haarlem_Station.JPG) (CC BY-SA 3.0 nl), [Milliped](https://commons.wikimedia.org/wiki/File:StationHaarlem-APR2018.jpg) (CC BY-SA 4.0), [Dan Kamminga](https://commons.wikimedia.org/wiki/File:Station_Haarlem.jpg) (CC BY 2.0), [Arjandb](https://commons.wikimedia.org/wiki/File:Station_Haarlem_03.JPG) (CC BY-SA 3.0 nl) and [Gerard Dukker, RCE](https://commons.wikimedia.org/wiki/File:Voorgevel,_overzicht_-_Haarlem_-_20095920_-_RCE.jpg) (CC BY-SA 4.0).

## What is estimated or left out

- The KPN-toren's decks and colors are estimated from [a photo by Choinowski](https://commons.wikimedia.org/wiki/File:Televisietoren_Haarlem.jpg) (CC BY-SA 4.0). Its mast ends at the map's 149.2 m, and the scan sees it up to 143 m.
- Windows, ornaments, sculpture and colors of the five models are estimated from those photos. The clocks all show ten past ten.
- The trains run at street level here, because the map is flat. The real tracks lie about 3.7 m above the street.
- Stepped, bell and neck gables of the old houses are drawn as plain gables, because we found no open source for which house has which.
