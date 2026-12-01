import { connection } from "next/server";
import { currentParty } from "@/lib/guests";
import { featureMissing } from "@/lib/features";
import { codeFor, passQrPng } from "@/lib/checkin-db";

// The signed-in guest's entry pass as a PNG, to keep on their phone (QR check-in add-on).
export async function GET() {
  await connection();
  const missing = featureMissing("checkin");
  if (missing) return missing;
  const party = await currentParty();
  if (!party || party.status !== "attending") return new Response("Not available", { status: 404 });
  const c = await codeFor(party.id);
  if (!c) return new Response("Not available", { status: 404 });
  const png = await passQrPng(c.scanUrl);
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Content-Disposition": `attachment; filename="entry-pass.png"`, "Cache-Control": "private, no-store" } });
}
