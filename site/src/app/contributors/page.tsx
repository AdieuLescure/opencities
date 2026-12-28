import type { Metadata } from "next";
import Image from "next/image";
import { T } from "@/components/text";
import { Paged } from "@/components/paged";
import { People } from "@/components/people";
import { DidFor, PlaceTicket } from "@/components/did";
import { Ticket } from "@/components/ticket";
import { contributors, generalOf } from "@/lib/contributors";

export const metadata: Metadata = { title: "Contributors", description: "The people who have built OpenCities, and what they added." };
export const revalidate = 3600;

export default async function Contributors() {
  const people = await Promise.all((await contributors()).map(async (c) => ({ ...c, general: await generalOf(c) })));
  return (
    <People>
      <Paged ids={people.map((c) => c.user)}>
        {people.map((c) => (
          <li key={c.user} id={c.user} className="flex scroll-mt-20 gap-4 border-b border-line py-6 sm:gap-5">
            <Image src={`https://github.com/${c.user}.png`} alt="" width={56} height={56} className="size-14 shrink-0 rounded-full bg-surface" />
            <div className="grid min-w-0 flex-1 gap-2">
              <h2 className="font-sans text-2xl font-semibold break-words"><a className="hover:underline" href={`https://github.com/${c.user}`} target="_blank" rel="noopener noreferrer">{c.user}</a></h2>
              <ul className="grid gap-1.5">
                {c.founder && (
                  <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <T k="people.started" />
                    <Ticket path={c.user} />
                  </li>
                )}
                {c.places.map((p) => <li key={p.place.id}><DidFor {...p} /></li>)}
                {c.pulls.map((p) => (
                  <li key={p.number} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-1.5">
                    <span className="min-w-0 flex-1 basis-72 break-words text-muted">{p.title}</span>
                    <Ticket path={`${c.user}/${p.number}`} picture={p.picture} number={p.number} />
                  </li>
                ))}
              </ul>
              {!c.founder && c.general.length > 0 && <div className="mt-1.5 flex flex-wrap gap-2.5">
                {c.general.map((w) => <PlaceTicket key={w.path} path={w.path} picture={w.picture} place={c.general.length > 1 || c.pulls.length ? w.place : null} />)}
              </div>}
            </div>
          </li>
        ))}
      </Paged>
    </People>
  );
}
