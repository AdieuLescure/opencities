"use client";
import { type Listed, placeIn } from "@/lib/brand";
import type { Did } from "@/lib/contributors";
import { localeOf, pathOf } from "@/lib/language";
import { T, useText } from "./text";
import { Ticket } from "./ticket";

/** Says what someone did for a place, such as "Added the city and improved 7 buildings". */
export function useDid() {
  const { t, count, language } = useText();
  return ({ kind }: Listed, did: Did) => {
    const things = new Intl.ListFormat(localeOf(language)).format((["buildings", "bridges", "businesses"] as const).flatMap((k) => (did[k] ? [count(k, did[k])] : [])));
    return did.added ? (things ? t(`people.both.${kind}`, { things }) : t(`people.added.${kind}`)) : t("people.improved", { things });
  };
}
/** The same after the place's name, such as "Boston: Added the city". */
export function DidFor({ place, did }: { place: Listed; did: Did }) {
  const { language } = useText(), { id, name } = placeIn(place, language), says = useDid()(place, did);
  return <T k="people.did" values={{ place: name, did: says }} links={{ a: pathOf(id) }} />;
}
/** The certificate for a place that came without a pull request. */
export function PlaceTicket({ place, ...ticket }: { path: string; picture: string | null; place: Listed | null }) { const { language } = useText(); return <Ticket {...ticket} label={place ? placeIn(place, language).name : undefined} />; }
export function SeePlace({ place }: { place: Listed }) { const { t, language } = useText(); return t("see3d", { place: placeIn(place, language).name }); }
