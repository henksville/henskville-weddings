import type { NextRequest } from "next/server";
import { audit, currentAdmin } from "@/lib/auth";
import { cardPdf, cardPng, type CardGuest } from "@/lib/card";
import { getContent } from "@/lib/content";
import { venuesFor } from "@/lib/content-defaults";
import { cardInputs, cardRequests, cardRows } from "@/lib/cards-data";
import { featureMissing } from "@/lib/features";
import { getSettings } from "@/lib/settings";

export const maxDuration = 120;

// Downloads printable invitation cards.
//   ?id=<party>&format=pdf|png  one guest's card
//   ?set=to-mail|requested&format=pdf  every requested card (not yet mailed, or all) in one PDF
//   &pw=1 also prints each guest's password on the card
//   ?general=1&format=pdf|png&events=all|main  the one general card, no name on it (events=all shows every event, default only the events for everyone)
//   &copies=N  (pdf) repeats the general card N times, one per page, for a print shop (default 1)
export async function GET(req: NextRequest) {
  const missing = featureMissing("cards");
  if (missing) return missing;
  const me = await currentAdmin("full");
  if (!me) return new Response("Please sign in", { status: 401 });
  const sp = req.nextUrl.searchParams;
  const format = sp.get("format") === "png" ? "png" : "pdf";
  const withPw = sp.get("pw") === "1";
  const id = sp.get("id");

  if (sp.get("general") === "1") {
    const { venues } = await getContent();
    const everyEvent = sp.get("events") === "all";
    const guest: CardGuest = { names: "", ceremony: everyEvent, general: true };
    const shown = venuesFor(venues, everyEvent);
    const copies = Math.min(500, Math.max(1, Math.floor(Number(sp.get("copies"))) || 1));
    await audit(me, "cards.downloaded_general", { format, copies, events: everyEvent ? "all" : "main" });
    const headers = { "Content-Disposition": `attachment; filename="general-invitation${everyEvent ? "-all-events" : ""}.${format}"`, "Cache-Control": "no-store" };
    if (format === "png") {
      const img = await cardPng(await getSettings(), guest, shown);
      return new Response(img.body, { headers: { ...headers, "Content-Type": "image/png" } });
    }
    const pdf = await cardPdf(await getSettings(), Array.from({ length: copies }, () => guest), () => shown);
    return new Response(pdf as BodyInit, { headers: { ...headers, "Content-Type": "application/pdf" } });
  }

  let rows;
  if (id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
    rows = await cardRows([id]);
  } else {
    rows = await cardRequests();
    rows = rows.filter((r) => !r.card_general); // guests on the general card are not printed one by one
    if (sp.get("set") !== "requested") rows = rows.filter((r) => !r.card_mailed_at);
  }
  if (!rows.length) return new Response("There are no cards to download.", { status: 404 });
  if (format === "png" && rows.length > 1) return new Response("Images are one guest at a time.", { status: 400 });

  const { guests, venuesOf } = await cardInputs(rows, withPw);
  await audit(me, withPw ? "cards.downloaded_pw" : "cards.downloaded", rows.length === 1 ? { party: rows[0].label } : { count: rows.length });
  const name = rows.length === 1 ? `invitation-${rows[0].label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}` : `invitations-${rows.length}`;
  const headers = { "Content-Disposition": `attachment; filename="${name}.${format}"`, "Cache-Control": "no-store" };

  if (format === "png") {
    const img = await cardPng(await getSettings(), guests[0], venuesOf(guests[0]));
    return new Response(img.body, { headers: { ...headers, "Content-Type": "image/png" } });
  }
  const pdf = await cardPdf(await getSettings(), guests, venuesOf);
  return new Response(pdf as BodyInit, { headers: { ...headers, "Content-Type": "application/pdf" } });
}
