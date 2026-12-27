import type { Text } from "./language.ts";
import { dirOf, pathOf } from "./language.ts";
import { WEEKLY } from "./wishes.ts";
import type { Week } from "./week.ts";

const safe = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** One short email in the visitor's language: a line, a button and a way off the list. No pictures, and nothing that reports whether it was opened. */
export function letter({ t, language }: Text, kind: "confirm" | "live", city: string, go: string, stop: string) {
  const weekly = kind === "confirm" && city === WEEKLY, says = weekly ? t("post.confirm.text") : t(`mail.${kind}.text`, { city }), button = weekly ? t("post.send") : t(`mail.${kind}.button`, { city }), off = t("mail.stop");
  return {
    subject: weekly ? t("post.confirm.subject") : t(`mail.${kind}.subject`, { city }),
    text: `${says}\n\n${button}: ${go}\n\n${off}: ${stop}\n\nOpenCities\n`,
    html: `<!doctype html><html lang="${language}" dir="${dirOf(language)}"><body style="margin:0;padding:32px 20px;font:17px/1.5 system-ui,sans-serif;color:#111"><div style="max-width:480px"><p style="margin:0 0 24px">${safe(says)}</p><p style="margin:0 0 32px"><a href="${safe(go)}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:#0b5cad;color:#fff;font-weight:600;text-decoration:none">${safe(button)}</a></p><p style="margin:0;font-size:14px"><a href="${safe(stop)}" style="color:#555">${safe(off)}</a> · OpenCities</p></div></body></html>`,
  };
}

/** The weekly postcard: a picture of the newest place, the other new ones, who contributed most and what people wish for. */
export function postcard({ t, language }: Text, { places, people, wanted }: Week, site: string, stop: string) {
  const [first, ...rest] = places, at = (id: string) => `${site}${pathOf(id)}`, off = t("mail.stop"), head = (s: string) => `<h2 style="margin:30px 0 8px;font-size:18px">${safe(s)}</h2>`, link = (go: string, s: string) => `<a href="${safe(go)}" style="color:#0b5cad;font-weight:600;text-decoration:none">${safe(s)}</a>`;
  const list = (rows: string[]) => `<p style="margin:0;line-height:1.900">${rows.join("<br>")}</p>`, others = rest.slice(0, 12), thanks = people.map((p) => [`${site}/contributors/${p}`, `@${p}`]);
  return {
    subject: t("post.subject", { city: first.name }),
    text: [`${t("post.new")}\n${[first, ...others].map((p) => `${p.name}: ${at(p.id)}`).join("\n")}`, thanks.length && `${t("post.thanks")}\n${thanks.map(([go, name]) => `${name}: ${go}`).join("\n")}`, wanted.length && `${t("wish.wanted")}\n${wanted.map((w) => `${w.name}: ${w.people}`).join("\n")}\n${t("search.build")}: ${site}/contribute`, `${off}: ${stop}\n\nOpenCities`].filter(Boolean).join("\n\n") + "\n",
    html: `<!doctype html><html lang="${language}" dir="${dirOf(language)}"><body style="margin:0;padding:24px 16px;background:#f3ecd9;font:16px/1.5 system-ui,sans-serif;color:#1c1a15"><div style="max-width:520px;margin:0 auto;padding:16px;background:#fffdf7;border-radius:8px"><a href="${safe(at(first.id))}"><img src="${safe(`${site}/places/${first.id}/preview.jpg`)}" alt="${safe(first.name)}" width="520" style="display:block;width:100%;height:auto;border-radius:4px"></a><h1 style="margin:18px 0 14px;font-size:26px;line-height:1.2">${safe(t("post.subject", { city: first.name }))}</h1><p style="margin:0"><a href="${safe(at(first.id))}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:#b3261e;color:#fff;font-weight:600;text-decoration:none">${safe(t("mail.live.button", { city: first.name }))}</a></p>${others.length ? head(t("post.new")) + list(others.map((p) => link(at(p.id), p.name))) : ""}${thanks.length ? head(t("post.thanks")) + list(thanks.map(([go, name]) => link(go, name))) : ""}${wanted.length ? head(t("wish.wanted")) + list(wanted.map((w) => `${safe(w.name)}: ${w.people} · ${link(`${site}/contribute`, t("search.build"))}`)) : ""}<p style="margin:30px 0 0;font-size:14px"><a href="${safe(stop)}" style="color:#555">${safe(off)}</a> · OpenCities</p></div></body></html>`,
  };
}
