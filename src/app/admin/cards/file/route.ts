import type { NextRequest } from "next/server";
import { audit, currentAdmin } from "@/lib/auth";
import { cardPdf, cardPng } from "@/lib/card";
import { cardInputs, cardRequests, cardRows } from "@/lib/cards-data";
import { featureMissing } from "@/lib/features";
import { getSettings } from "@/lib/settings";

export const maxDuration = 120;

// Downloads printable invitation cards.
//   ?id=<party>&format=pdf|png  one guest's card
//   ?set=to-mail|requested&format=pdf  every requested card (not yet mailed, or all) in one PDF
//   &pw=1 also prints each guest's password on the card
export async function GET(req: NextRequest) {
  const missing = featureMissing("cards");
  if (missing) return missing;
  const me = await currentAdmin("full");
  if (!me) return new Response("Please sign in", { status: 401 });
  const sp = req.nextUrl.searchParams;
  const format = sp.get("format") === "png" ? "png" : "pdf";
  const withPw = sp.get("pw") === "1";
  const id = sp.get("id");

  let rows;
  if (id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
    rows = await cardRows([id]);
  } else {
    rows = await cardRequests();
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
