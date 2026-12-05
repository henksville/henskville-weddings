import { processQueue } from "@/lib/queue";
import { scheduleReminders } from "@/lib/reminders";
import { scheduleFinalPasses } from "@/lib/passes";
import { retentionStep } from "@/lib/retention";
import { safeEqual } from "@/lib/secure";

// Called by Vercel Cron every 5 minutes (see vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  const reminders = await scheduleReminders();
  const passes = await scheduleFinalPasses();
  const sent = await processQueue();
  const retention = await retentionStep(); // guest data erase, only when the owner switched it on
  return Response.json({ ok: true, reminders, passes, sent, retention });
}
