import { connection, type NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { q } from "@/lib/db";
import { audit, currentAdmin } from "@/lib/auth";
import { featureMissing } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { paperColors } from "@/lib/settings-core";
import { TZ } from "@/lib/tz";
import { buildMenuPdf, type MenuPdfFonts } from "@/lib/menu-pdf";
import type { MenuChoice } from "@/lib/menu";

export const maxDuration = 60;

let fonts: Promise<MenuPdfFonts> | null = null;
const loadFonts = () => (fonts ??= (async () => {
  const dir = join(process.cwd(), "src/assets/fonts");
  const [display, serif, italic] = await Promise.all(["bodoni-moda-latin-400-normal.woff", "cormorant-garamond-latin-500-normal.woff", "cormorant-garamond-latin-400-italic.woff"].map((f) => readFile(join(dir, f))));
  return { display, serif, italic };
})().catch((e) => { fonts = null; throw e; }));

// PDFs for the caterer (Signature): ?kind=tally (how many of each dish) or ?kind=guests (every confirmed guest's
// choices and allergy notes). &view=1 opens it in the browser for printing instead of downloading.
// Any signed-in admin, planners included: they pass these to the caterer.
export async function GET(req: NextRequest) {
  await connection(); // always per request: never prerendered at build time
  const missing = featureMissing("menu");
  if (missing) return missing;
  const me = await currentAdmin("full");
  if (!me) return new Response("Please sign in", { status: 401 });
  const s = await getSettings();
  if (!s.menu.enabled) return new Response("Meal choice is off for this wedding.", { status: 404 });
  const kind = req.nextUrl.searchParams.get("kind") === "guests" ? "guests" : "tally";
  const rows = await q<{ party_id: string; first_name: string; last_name: string; title: string; menu: MenuChoice | null; guest_note: string | null }>(
    `SELECT m.party_id, m.first_name, m.last_name, m.title, m.menu, p.guest_note
       FROM party_members m JOIN parties p ON p.id=m.party_id WHERE p.status='attending' ORDER BY m.party_id, m.position`);
  const people = rows.map((r) => ({
    party: r.party_id, name: [r.title, r.first_name, r.last_name].filter(Boolean).join(" "), last: r.last_name || r.first_name,
    choice: r.menu, note: r.guest_note,
  }));
  const generatedAt = new Date().toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  const c = paperColors(s.theme.colors);
  const bytes = await buildMenuPdf(kind, { couple: s.couple.names, when: s.when, menu: s.menu, people, generatedAt }, await loadFonts(),
    { ink: c.ink, soft: c.muted, accent: c.primary, highlight: c.highlight, line: c.line });
  await audit(me, "guests.menu_pdf", { kind, guests: people.length });
  const slug = s.couple.names.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "wedding";
  const name = `${slug}-${kind === "tally" ? "menu-tally" : "guest-meals"}.pdf`;
  const view = req.nextUrl.searchParams.get("view") === "1";
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `${view ? "inline" : "attachment"}; filename="${name}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
