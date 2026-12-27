# What we learned building Doha

- **Keep recent landmarks simple.** [Qatar's copyright law](https://www.wipo.int/edocs/lexdocs/laws/en/qa/qa001en.pdf) (Law No. 7 of 2002) protects architecture for 50 years after the architect's death. Its exceptions, in Articles 18 to 25, don't mention buildings in public places. So the landmarks here have at most 13 plain sections each.
- **A tower can be a part inside a building without a name.** OpenStreetMap has Doha Tower as a `building:part`, inside an unnamed office outline (`w1473564907`). Its file in `buildings/` uses the outline's id, because the part's own id isn't a building on this map.
- **The map records West Bay's towers well, and little else.** Of 44,200 buildings drawn, 815 have a recorded height and 3,156 have floors. The rest are estimates.
- **Lusail isn't on this map.** The map reaches 8 km from its center, so the Lusail towers, Katara Towers and Lusail Stadium lie north of its edge.
