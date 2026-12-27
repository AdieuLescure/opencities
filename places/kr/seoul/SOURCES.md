# Seoul

Checked 2026-12-27. Map geometry and recorded heights are from
[OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
via the [BBBike Seoul extract](https://download.bbbike.org/osm/bbbike/Seoul/).

[G1 Seoul](../../../site/scripts/art/seoul-g1.mjs) uses the
[mapped site boundary](https://www.openstreetmap.org/way/1136100460)
and [Seoul's 104 m planning limit](https://news.seoul.go.kr/citybuild/archives/531439),
not a measured roof height. The [north view](https://www.mk.co.kr/en/special-edition/12230015)
and [Hyundai Engineering's evening photo](https://biz.chosun.com/en/en-realestate/2026/04/17/XSRUP2EAAVGUFEB5VTT6VWSXPU/)
show the completed towers. Footprints, the lower tower's height, terrace
levels and panel spacing are estimates. No photo or plan is embedded.

[Jongno Tower](https://www.openstreetmap.org/way/1206228046) uses the
mapped heights and profiles of the [base](https://www.openstreetmap.org/way/142096703),
[upper block](https://www.openstreetmap.org/way/1203371172) and supporting cores.
The [architect's description and photographs](https://vinoly.com/works/jongno-tower/)
inform the 10 m projecting frame, curved glazing and open ring. The profiles
are simplified and the lattice, colors and spacing are estimates.

The quarter outlines, house selection and roof palette adapt
[Jetpack City’s hanok work](https://github.com/andyszy/jetpack-city/blob/7f5feb5fbf4e2d2fd9d2552577df54a4f7f09d66/src/worker/hanok.ts).
[Ikseon-dong](https://www.openstreetmap.org/way/980200451) follows the mapped
quarter. The Bukchon boundary and the identification of individual houses
are estimates, not a register of protected buildings. In two clusters around
37.5826, 126.9835 and 37.5735, 126.9898, the
[hanok generator](../../../site/scripts/art/seoul-hanok.mjs) follows mapped
rectangular, L- and U-shaped wings. The curved tile pitches, 30 cm eaves,
timber bays and plaster panels are approximations. Irregular plots and
other lanes retain simpler roofs.

The [Jetpack City Seoul exports](https://github.com/andyszy/jetpack-city/tree/2672772388eb350dbbbdf2b2271e715d4c6752f1)
credit OpenStreetMap contributors and Overture Maps. The MIT notice below
applies to the models and adapted code. No photographs, commercial signs,
flags, modern sculptures or reliefs were imported.

- [Orakai](https://www.openstreetmap.org/way/1214925482) has a mapped
  91 m roof. The mast reaching about 105 m is an estimate.
- The [Nakwon podium](https://www.openstreetmap.org/way/239346929) and
  [apartments](https://www.openstreetmap.org/way/626418050) share one
  model. The shops, pier locations, equipment reaching about 62 m and
  5.6 m headroom are estimates. The model is open over Samil-daero.
- [Tapgol Park](https://www.openstreetmap.org/relation/11504980) uses the
  architecture from [the source drawing](https://github.com/andyszy/jetpack-city/blob/aefc8acf9750e8f89ba0c060c27da3c30a3e3db3/src/landmarks/seoul/tapgol.ts).
  Its walls, gate, pavilion, pagoda, shelter, offices, benches and lamps
  follow the local terrain. The map supplies trees and paving.

The original [landmark drawings](../../../site/scripts/art/seoul.mjs) use
OpenStreetMap footprints and the mapped roof heights for
[Gwanghwamun](https://www.openstreetmap.org/way/170199440) and
[Geunjeongjeon](https://www.openstreetmap.org/way/170199428).
The [gate view](https://commons.wikimedia.org/wiki/File:Gwanghwamun_20240413.jpg)
and [heritage description of the hall](https://www.heritage.go.kr/DATA1/heritage/hub_img/html/cul_1111102230000.html)
guide the estimated arch widths, roof curves, painted timbers and brackets.
For [Myeongdong Cathedral](https://www.openstreetmap.org/way/210335697),
the [heritage record](https://www.heritage.go.kr/DATA1/heritage/hub_img/html/cul_1331102580000.html)
gives 23 m for the nave and 45 m for the tower, rather than the 47 m
on the [separate bell tower](https://www.openstreetmap.org/way/1139745172).
The model replaces both outlines. The roof pitches, clock,
window spacing and colors are estimates from a
[side view](https://commons.wikimedia.org/wiki/File:Myeongdong_Cathedral_01_(cropped).jpg).

The [King Sejong monument](https://www.openstreetmap.org/way/380883710)
is represented by an original seated pictogram, not a copy of the sculpture.
[Seoul Future Heritage](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=393)
gives the southward orientation and the 6.2 m by 4.3 m figure on a 4.2 m
pedestal. The stepped base and colors are estimates. The model replaces the
[underground gallery](https://www.openstreetmap.org/way/380883714) block.

The [palace generator](../../../site/scripts/art/seoul-palace.mjs) follows
the mapped rings of the [palace grounds](https://royal.khs.go.kr/ROYAL/contents/R701000000.do?schGroupCode=gbg&schGroupCodeNm=%EA%B2%BD%EB%B3%B5%EA%B6%81).
For unmeasured buildings with tower-like estimates, it uses 6 m for galleries,
10 m for halls and 8 m for outbuildings. The
[Gyeonghoeru pavilion](https://www.heritage.go.kr/DATA1/heritage/hub_img/html/cul_1111102240000.html)
uses 48 supports and [approximate dimensions](https://pynce43.tistory.com/566775),
not the automatic 7.4 m estimate. [Geunjeongmun](https://encykorea.aks.ac.kr/Article/E0002441)
and [Heungnyemun](https://dh.aks.ac.kr/sillokwiki/index.php/흥례문%28興禮門%29)
have three passages each. Clearance and timber details are estimates.

The [subway entrance generator](../../../site/scripts/art/seoul-metro.mjs)
uses mapped stair axes and exit numbers. The covered entrances at Jonggak
[5](https://commons.wikimedia.org/wiki/File:Seoul-metro-131-Jonggak-station-entrance-05-20181125-172406.jpg)
and [6](https://commons.wikimedia.org/wiki/File:Seoul-metro-131-Jonggak-station-entrance-06-20181125-172258.jpg)
and open entrances at Jongno 3-ga
[10](https://commons.wikimedia.org/wiki/File:Seoul-metro-Jongno-3ga-station-entrance-10-20181126-075456.jpg)
and [11](https://commons.wikimedia.org/wiki/File:Seoul-metro-Jongno-3ga-station-entrance-11-20181126-075414.jpg)
use estimated dimensions and colors. The lettering is original. Only the
street-level entrance is modeled, not the passage underground.

## Jetpack City

MIT License

Copyright (c) 2026 dannomayernotabot

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
