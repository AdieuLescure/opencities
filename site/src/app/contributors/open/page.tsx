import { Board, metaFor } from "../board";

export const metadata = metaFor("/contributors/open", "Still open", "The large cities that aren't on the open-source 3D map yet. Pick one and build it.");
export const revalidate = 3600;
export default function Page() { return <Board tab="/contributors/open" />; }
