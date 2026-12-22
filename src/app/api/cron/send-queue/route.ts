import { processQueue } from "@/lib/queue";
import { scheduleReminders } from "@/lib/reminders";
import { scheduleFinalPasses } from "@/lib/passes";
import { retentionStep } from "@/lib/retention";
import { safeEqual } from "@/lib/secure";
import { DRIP_SIZE } from "@/lib/templates";
import { demoMode } from "@/lib/demo";

// Called by Vercel Cron every 15 minutes (see vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>".
// Kept above 5 minutes so the database it wakes can scale back to zero between runs.
// DRIP_SIZE per run, not the full hourly room, so a big batch trickles out steadily instead of bursting.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  // Demos never send anything (see lib/demo.ts), so skip the DB entirely instead of just no-op'ing once
  // inside it — otherwise this runs every minute and never lets a demo's database scale to zero.
  if (demoMode()) return Response.json({ ok: true, demo: true });
  const reminders = await scheduleReminders();
  const passes = await scheduleFinalPasses();
  const sent = await processQueue(DRIP_SIZE);
  const retention = await retentionStep(); // guest data erase, only when the owner switched it on
  return Response.json({ ok: true, reminders, passes, sent, retention });
}
