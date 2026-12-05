import { audit, currentAdmin } from "@/lib/auth";
import { exportAllData } from "@/lib/retention";
import { demoBlocked } from "@/lib/demo";

// One JSON file with everything held about guests (no passwords). Owners only.
export async function GET() {
  const me = await currentAdmin("full");
  if (!me) return new Response("Please sign in", { status: 401 });
  if (me.role !== "owner") return new Response("Only the owner can download this.", { status: 403 });
  if (demoBlocked()) return new Response("This is a demo, so downloads are switched off.", { status: 403 });
  const data = await exportAllData();
  await audit(me, "retention.exported", { parties: data.parties.length });
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="guest-data-${new Date().toISOString().slice(0, 10)}.json"`, "Cache-Control": "no-store" },
  });
}
