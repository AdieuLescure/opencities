import { Suspense } from "react";
import { firstFiles } from "opencities/opening";
import { early } from "@/lib/early";
import { allPlaces, placeFile } from "@/lib/places";
import { Start } from "./opens";
import { Solo } from "./solo";

/** The page with the map. `id` is the place in the address, if there is one. `away` is for pages that cover the map, which don't need it yet. */
export async function MapPage({ id, away = false }: { id?: string; away?: boolean }) {
  const places = await allPlaces(), file = away ? null : await placeFile(id ?? places[0].id), first = file && firstFiles(file, "/places"), listed = file?.solo && file.walk && places.find((p) => p.id === file.id);
  return <>{first && <script dangerouslySetInnerHTML={{ __html: early(first, !id) }} />}<Suspense>{listed ? <Solo place={listed} walk={file.walk!} /> : <Start places={places} />}</Suspense></>;
}
