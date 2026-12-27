import type { Text } from "./language.ts";
import { dirOf } from "./language.ts";

const safe = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** One short email in the visitor's language: a line, a button and a way off the list. No pictures, and nothing that reports whether it was opened. */
export function letter({ t, language }: Text, kind: "confirm" | "live", city: string, go: string, stop: string) {
  const says = t(`mail.${kind}.text`, { city }), button = t(`mail.${kind}.button`, { city }), off = t("mail.stop");
  return {
    subject: t(`mail.${kind}.subject`, { city }),
    text: `${says}\n\n${button}: ${go}\n\n${off}: ${stop}\n\nOpenCities\n`,
    html: `<!doctype html><html lang="${language}" dir="${dirOf(language)}"><body style="margin:0;padding:32px 20px;font:17px/1.5 system-ui,sans-serif;color:#111"><div style="max-width:480px"><p style="margin:0 0 24px">${safe(says)}</p><p style="margin:0 0 32px"><a href="${safe(go)}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:#0b5cad;color:#fff;font-weight:600;text-decoration:none">${safe(button)}</a></p><p style="margin:0;font-size:14px"><a href="${safe(stop)}" style="color:#555">${safe(off)}</a> · OpenCities</p></div></body></html>`,
  };
}
