import { after, connection } from "next/server";
import { fillFromHandoffIfEmpty } from "@/lib/handoff";

export const maxDuration = 300;

// The business site calls this once right after building the site, to start the first fill (src/lib/handoff.ts).
// It answers straight away and does the work afterwards. Calling it again does nothing once the fill has run.
export async function GET() {
  await connection(); // runs on every request, never prerendered at build time
  if (!process.env.HANDOFF_URL) return new Response("Not found", { status: 404 });
  after(() => fillFromHandoffIfEmpty().catch((e) => console.error(e)));
  return Response.json({ started: true }, { status: 202 });
}
