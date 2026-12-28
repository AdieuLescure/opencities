import { Board, metaFor } from "../board";

export const metadata = metaFor("/contributors/leaderboard", "Leaderboard", "The people who built OpenCities, the open-source 3D map, and how much of the world each of them mapped.");
export const revalidate = 3600;
export default function Page() { return <Board tab="/contributors/leaderboard" />; }
