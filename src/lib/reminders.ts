import "server-only";
import { q, one } from "./db";
import { smsReady } from "./sms";
import { remindersDueBy, scheduleFor, todayCentral } from "./deadline";
import { hasFeature } from "./plans";
import { TZ } from "./tz";

type Settings = { auto: boolean };

/** Whether automatic RSVP reminders are switched on (they are unless an admin turns them off). */
export async function reminderSettings(): Promise<Settings> {
  const row = await one<{ data: Partial<Settings> }>("SELECT data FROM site_content WHERE key='rsvp'");
  return { auto: row?.data?.auto !== false };
}

export async function saveReminderSettings(s: Settings, by: string) {
  await q(`INSERT INTO site_content (key, data, updated_by, updated_at) VALUES ('rsvp', $1, $2, now())
           ON CONFLICT (key) DO UPDATE SET data=EXCLUDED.data, updated_by=EXCLUDED.updated_by, updated_at=now()`, [JSON.stringify(s), by]);
}

const centralHour = (now = new Date()) =>
  Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(now));

/**
 * Queues the automatic reminders that are due today for guests who have not replied.
 * Runs with the 5-minute scheduler but only adds reminders between 9am and 7pm local time,
 * so nobody gets a text at night. If several were missed (for example while switched off), only one is sent.
 * Texts are only queued once Twilio is connected.
 */
export async function scheduleReminders(opts: { anyHour?: boolean } = {}) {
  if (!hasFeature("autoReminders") || !(await reminderSettings()).auto) return 0;
  const hour = centralHour();
  if (!opts.anyHour && (hour < 9 || hour >= 19)) return 0;
  const today = todayCentral();
  const textsOn = hasFeature("sms") && (smsReady() || process.env.NODE_ENV !== "production");
  const rows = await q<{ id: string; email: string | null; phone: string | null; sms_ok: boolean; auto_reminders: number; rsvp_due: string; rsvp_window: number; recent: boolean }>(
    `SELECT p.id, p.email, p.phone, p.sms_ok, p.auto_reminders, p.rsvp_due, p.rsvp_window,
            EXISTS (SELECT 1 FROM messages m WHERE m.party_id=p.id AND m.kind IN ('reminder','invite') AND m.status IN ('queued','sending','sent')
                    AND m.created_at > now() - interval '2 days') AS recent
       FROM parties p
      WHERE p.status='pending' AND p.rsvp_due IS NOT NULL AND p.rsvp_due >= $1 AND p.auto_reminders < 7`, [today]);
  let queued = 0;
  for (const r of rows) {
    if (r.auto_reminders >= scheduleFor(r.rsvp_window).length) continue;
    const due = remindersDueBy(r.rsvp_due, today, r.rsvp_window);
    if (due <= r.auto_reminders) continue;
    // Claim this reminder so two scheduler runs never both send it.
    const claimed = await one("UPDATE parties SET auto_reminders=$2 WHERE id=$1 AND auto_reminders=$3 RETURNING id", [r.id, due, r.auto_reminders]);
    if (!claimed) continue;
    if (r.recent) continue; // they heard from us in the last two days (a manual reminder or their invitation); skip this one
    const batch = `auto-${due}`;
    if (r.email) { await q("INSERT INTO messages (party_id, channel, kind, batch, created_by) VALUES ($1,'email','reminder',$2,'automatic')", [r.id, batch]); queued++; }
    if (textsOn && r.phone && r.sms_ok) { await q("INSERT INTO messages (party_id, channel, kind, batch, created_by) VALUES ($1,'sms','reminder',$2,'automatic')", [r.id, batch]); queued++; }
  }
  return queued;
}
