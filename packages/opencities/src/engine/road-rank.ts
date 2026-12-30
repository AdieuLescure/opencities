/** What a street is, apart from how wide it is: the usual width of its kind, in meters. */
type Line = readonly number[];
type Ranked = { roads: Line[]; decks?: Line[]; ranks?: { roads: number[]; decks: number[] } };

/** Holds the streets whose width was measured. */
const ranks = new WeakMap<Line, number>();
/** Remembers the kinds of a scene's streets. A map whose widths are the usual ones of each kind has no `ranks`, because there the width says it all. */
export function rankStreets({ roads, decks, ranks: by }: Ranked) {
  by?.roads.forEach((rank, i) => { if (roads[i]) ranks.set(roads[i], rank); });
  by?.decks.forEach((rank, i) => { if (decks?.[i]) ranks.set(decks[i], rank); });
}
/** Gives a line that was made from another the same kind. */
export const likeRank = <T extends Line>(line: T, from: Line) => { const rank = ranks.get(from); if (rank !== undefined) ranks.set(line, rank); return line; };
/** How important a street is: 9 and up has traffic, 11 and up is a main road, 16 a motorway. Never use a street's width for that. */
export const rankOf = (line: Line) => ranks.get(line) ?? line[0];
/** Whether its width was measured, so what lies beside it has its real size too. */
export const isMeasured = (line: Line) => ranks.has(line);

/** Meters of sidewalk on each side, typical for the kind of street. Beside a roadway of a measured width it is a usual real one, because the wide one would reach into the houses. No source says how wide each is. */
export const sidewalkOf = (line: Line) => isMeasured(line) ? (rankOf(line) >= 9 ? 2.4 : 1.6) : line[0] >= 9 ? 7 : 4;
