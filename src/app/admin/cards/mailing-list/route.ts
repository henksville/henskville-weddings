import { audit, currentAdmin } from "@/lib/auth";
import { parseAddress } from "@/lib/guestcore";
import { cardRequests, envelopeName } from "@/lib/cards-data";
import { featureMissing } from "@/lib/features";

// Mailing list for the printed cards, one row per envelope, ready for label printing or a mail merge.
export async function GET() {
  const missing = featureMissing("cards");
  if (missing) return missing;
  const me = await currentAdmin("full");
  if (!me) return new Response("Please sign in", { status: 401 });
  const rows = await cardRequests();
  const cell = (v: string | null | undefined) => {
    const s = (v ?? "").replace(/"/g, '""');
    return /^[=+\-@]/.test(s) ? `"'${s}"` : `"${s}"`; // stop spreadsheet formula injection
  };
  const lines = [["Name", "Address line 1", "Address line 2", "City", "State", "ZIP", "Country", "Full address", "Restricted event guest", "Card", "Mailed"].join(",")];
  for (const r of rows) {
    const a = parseAddress(r.address);
    lines.push([envelopeName(r), a.line1, a.line2, a.city, a.state, a.zip, a.country, r.address, r.ceremony ? "Yes" : "No", r.card_general ? "General" : "Personalised",
      r.card_mailed_at ? new Date(r.card_mailed_at).toISOString().slice(0, 10) : ""].map(cell).join(","));
  }
  await audit(me, "cards.mailing_list", { count: rows.length });
  return new Response("﻿" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="invitation-mailing-list.csv"`, "Cache-Control": "no-store" },
  });
}
