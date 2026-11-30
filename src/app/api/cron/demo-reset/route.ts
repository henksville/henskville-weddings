import { q } from "@/lib/db";
import { resetDemo } from "@/lib/demo-fill";
import { safeEqual } from "@/lib/secure";

// Sales demos only: every night Vercel Cron clears what visitors did and fills the demo couple again.
// On client sites (no DEMO_MODE) this does nothing.
export async function GET(req: Request) {
  if (process.env.DEMO_MODE !== "1") return new Response("Not found", { status: 404 });
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  await resetDemo((sql, params) => q(sql, params));
  return Response.json({ ok: true });
}
