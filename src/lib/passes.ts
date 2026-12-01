import "server-only";
import { q } from "./db";
import { smsReady } from "./sms";
import { eventsOfSite } from "./checkin-db";
import { hasFeature } from "./plans";
import { getSettings } from "./settings";
import { eventStartMs, finalReminderDue, type PassKind } from "./pass-messages";

// Sending the QR entry pass (QR check-in add-on): once when a party says it is coming, and once more 24 hours
// before each QR event. Messages go through the same queue as invitations, so the hourly limits apply.

const textsOn = () => hasFeature("sms") && (smsReady() || process.env.NODE_ENV !== "production");

/** Queues one pass message per channel for a party. Each party gets each one only once (a unique index), so this is safe to repeat. */
async function queuePass(party: { id: string; email: string | null; phone: string | null; sms_ok: boolean }, kind: PassKind, eventId: string | null) {
  let queued = 0;
  const add = async (channel: "email" | "sms") => {
    const r = await q("INSERT INTO messages (party_id, channel, kind, event_id, batch, created_by) VALUES ($1,$2,$3,$4,$5,'automatic') ON CONFLICT DO NOTHING RETURNING id",
      [party.id, channel, kind, eventId, `${kind}-${eventId ?? "rsvp"}`]);
    queued += r.length;
  };
  if (party.email) await add("email");
  if (textsOn() && party.phone && party.sms_ok) await add("sms");
  return queued;
}

/** Right after a party replies that it is coming: its entry pass by email and text. Never throws, so a reply is never lost over it. */
export async function sendPassAfterRsvp(partyId: string) {
  try {
    if (!hasFeature("checkin")) return 0;
    const [p] = await q<{ id: string; email: string | null; phone: string | null; sms_ok: boolean }>("SELECT id, email, phone, sms_ok FROM parties WHERE id=$1 AND status='attending'", [partyId]);
    return p ? await queuePass(p, "pass", null) : 0;
  } catch (e) {
    console.error("[passes] could not queue the entry pass", e);
    return 0;
  }
}

/** Run by the scheduler: for each QR event that starts within 24 hours, queue the last reminder for the parties going to it. */
export async function scheduleFinalPasses(now = Date.now()) {
  if (!hasFeature("checkin")) return 0;
  let queued = 0;
  const restrictedOn = (await getSettings()).restricted.enabled;
  for (const e of await eventsOfSite()) {
    if (!finalReminderDue(eventStartMs(e.date, e.time), now)) continue;
    const parties = await q<{ id: string; email: string | null; phone: string | null; sms_ok: boolean }>(
      "SELECT id, email, phone, sms_ok FROM parties WHERE status='attending' AND ($1::boolean = false OR ceremony)", [e.restricted && restrictedOn]);
    for (const p of parties) queued += await queuePass(p, "passfinal", e.id);
  }
  return queued;
}
