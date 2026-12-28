import { Board, metaFor } from "../board";

export const metadata = metaFor("/contributors/build", "Build with it", "Put a real city in 3D into your own app or game, free and open source.");
export const revalidate = 3600;
export default function Page() { return <Board tab="/contributors/build" />; }
