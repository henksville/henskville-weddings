import "server-only";
import { q, one } from "./db";
import { sendEmail } from "./email";
import { sendSms, smsReady } from "./sms";
import { revealPw } from "./guests";
import { cleanWindow, type RsvpWindow } from "./deadline";
import { DRIP_SIZE, emailContent, MAX_REMINDERS, reminderSms, updateEmail, updateSmsText, type Channel, type Kind } from "./templates";
import { getSettings, siteUrl } from "./settings";
import { codeFor, codeOf, eventsOfSite, passQrPng } from "./checkin-db";
import { isPassKind, passEmail, passLink, passSmsText, type PassKind } from "./pass-messages";
import { brandOf } from "./settings-core";
import { getContent } from "./content";
import { chaptersFor } from "./content-defaults";
import { hasFeature } from "./plans";
import { TZ } from "./tz";
import { reminderSettings } from "./reminders";

export type MsgKind = Kind | "update";

type Msg = { id: string; party_id: string | null; channel: Channel; kind: MsgKind | PassKind; update_id: string | null; event_id: string | null };
type PartyRow = { entry_version: number; id: string; status: string; email: string | null; phone: string | null; sms_ok: boolean; ceremony: boolean; pw_enc: string; names: string; due: string };

/** How many of this channel's hourly allowance were used in the last 60 minutes. */
export async function usedThisHour(channel: Channel) {
  const r = await one<{ n: number }>(
    "SELECT count(*)::int AS n FROM messages WHERE channel=$1 AND status IN ('sent','failed','sending') AND attempted_at > now() - interval '1 hour'", [channel]);
  return r?.n ?? 0;
}

/** How many emails were sent (or attempted) in the last 24 hours, for the daily cap (see reminderSettings.dailyCap). */
export async function usedToday(channel: Channel) {
  const r = await one<{ n: number }>(
    "SELECT count(*)::int AS n FROM messages WHERE channel=$1 AND status IN ('sent','failed','sending') AND attempted_at > now() - interval '24 hours'", [channel]);
  return r?.n ?? 0;
}

async function finish(id: string, status: string, extra: { to?: string | null; provider?: string; error?: string } = {}) {
  await q(`UPDATE messages SET status=$2, to_addr=coalesce($3,to_addr), provider_id=$4, error=$5, sent_at=CASE WHEN $2='sent' THEN now() ELSE sent_at END WHERE id=$1`,
    [id, status, extra.to ?? null, extra.provider ?? null, extra.error ?? null]);
}

async function deliver(m: Msg) {
  const p = m.party_id ? await one<PartyRow>(
    `SELECT p.id, p.status, p.email, p.phone, p.sms_ok, p.ceremony, p.pw_enc, p.entry_version,
            coalesce(p.rsvp_due, to_char((now() AT TIME ZONE $2)::date + p.rsvp_window, 'YYYY-MM-DD')) AS due, string_agg(trim(pm.title || ' ' || pm.first_name), ' & ' ORDER BY pm.position) AS names
       FROM parties p LEFT JOIN party_members pm ON pm.party_id=p.id WHERE p.id=$1 GROUP BY p.id`, [m.party_id, TZ]) : null;
  if (!p) return finish(m.id, "skipped", { error: "Guest was removed." });
  if (m.kind === "reminder" && p.status !== "pending") return finish(m.id, "skipped", { error: "They already replied." });
  if (isPassKind(m.kind)) return deliverPass(m, p);
  const [settings, content] = await Promise.all([getSettings(), getContent()]);
  const brand = brandOf(settings);
  const events = chaptersFor(content, !settings.restricted.enabled || p.ceremony).map((c) => ({ title: c.title, date: c.date }));
  const r = { firstNames: p.names || "friend", password: revealPw(p.pw_enc), events, due: p.due, menu: settings.menu.enabled };
  // The first invitation that goes out starts the guest's 60 days to reply.
  const started = () => m.kind === "invite" ? q("UPDATE parties SET rsvp_due=$2 WHERE id=$1 AND rsvp_due IS NULL", [p.id, p.due]) : null;
  let upd: { subject: string; body: string; sms: string; includePassword: boolean; includePass: boolean } | null = null;
  if (m.kind === "update") {
    const u = m.update_id ? await one<{ subject: string | null; body: string | null; sms: string | null; include_password: boolean; include_pass: boolean }>("SELECT subject, body, sms, include_password, include_pass FROM updates WHERE id=$1", [m.update_id]) : null;
    if (!u) return finish(m.id, "skipped", { error: "The update was removed." });
    upd = { subject: u.subject ?? "", body: u.body ?? "", sms: u.sms ?? "", includePassword: u.include_password, includePass: u.include_pass && hasFeature("checkin") };
    // Each coming party's own wedding-day entry pass (QR check-in add-on).
    if (upd.includePass && p.status === "attending") Object.assign(r, { passUrl: `${await siteUrl()}/pass/${codeOf(p.id, p.entry_version)}` });
  }

  if (m.channel === "email") {
    if (!p.email) return finish(m.id, "skipped", { error: "No email address." });
    try {
      const id = await sendEmail({ to: p.email, ...(upd ? updateEmail(brand, upd, r) : emailContent(brand, m.kind as Kind, r)) });
      await started();
      return finish(m.id, "sent", { to: p.email, provider: id });
    } catch (e) {
      return finish(m.id, "failed", { to: p.email, error: (e as Error).message.slice(0, 300) });
    }
  }
  if (!hasFeature("sms")) return finish(m.id, "skipped", { error: "Texts are not part of this package." });
  if (!p.phone) return finish(m.id, "skipped", { error: "No mobile number." });
  if (!p.sms_ok) return finish(m.id, "skipped", { error: "This guest has not agreed to texts." });
  if (m.kind === "invite") return finish(m.id, "skipped", { error: "Invitations go by email only." });
  const res = await sendSms(p.phone, upd ? updateSmsText(brand, upd, r) : reminderSms(brand, r));
  if (res.ok) return finish(m.id, "sent", { to: p.phone, provider: res.id });
  if (res.optedOut) await q("UPDATE parties SET sms_ok=false WHERE id=$1", [p.id]);
  return finish(m.id, "failed", { to: p.phone, error: res.error });
}

/** The entry pass (QR check-in add-on): by email with the QR shown inline, or by text with a link to it. Only for parties that are coming. */
async function deliverPass(m: Msg, p: PartyRow) {
  if (p.status !== "attending") return finish(m.id, "skipped", { error: "They are not coming." });
  if (!hasFeature("checkin")) return finish(m.id, "skipped", { error: "QR check-in is not part of this package." });
  const c = await codeFor(p.id);
  if (!c) return finish(m.id, "skipped", { error: "Guest was removed." });
  const kind = m.kind as PassKind;
  const settings = await getSettings();
  const all = (await eventsOfSite()).filter((e) => !(e.restricted && settings.restricted.enabled) || p.ceremony);
  const event = kind === "passfinal" ? all.find((e) => e.id === m.event_id) ?? null : null;
  if (kind === "passfinal" && !event) return finish(m.id, "skipped", { error: "That event is no longer a check-in event for this guest." });
  const brand = brandOf(settings);
  const link = passLink(await siteUrl(), c.code), firstNames = p.names || "friend";
  if (m.channel === "email") {
    if (!p.email) return finish(m.id, "skipped", { error: "No email address." });
    try {
      const png = await passQrPng(c.scanUrl);
      const id = await sendEmail({ to: p.email, ...passEmail(brand, kind, { firstNames, link, events: all, event }),
        attachments: [{ filename: "entry-pass.png", content: png.toString("base64"), content_id: "entry-pass" }] });
      return finish(m.id, "sent", { to: p.email, provider: id });
    } catch (e) {
      return finish(m.id, "failed", { to: p.email, error: (e as Error).message.slice(0, 300) });
    }
  }
  if (!hasFeature("sms")) return finish(m.id, "skipped", { error: "Texts are not part of this package." });
  if (!p.phone) return finish(m.id, "skipped", { error: "No mobile number." });
  if (!p.sms_ok) return finish(m.id, "skipped", { error: "This guest has not agreed to texts." });
  const res = await sendSms(p.phone, passSmsText(brand, kind, { firstNames, link, event }));
  if (res.ok) return finish(m.id, "sent", { to: p.phone, provider: res.id });
  if (res.optedOut) await q("UPDATE parties SET sms_ok=false WHERE id=$1", [p.id]);
  return finish(m.id, "failed", { to: p.phone, error: res.error });
}

/**
 * Sends the next waiting messages, never more than the admin's hourly rate per channel in any 60 minutes, nor
 * (for email) the daily cap in any 24 hours — both set in Admin > Invitations > Sending rate.
 * Safe to run from the scheduler and the "send now" button at the same time: rows are claimed atomically.
 */
export async function processQueue(maxPerChannel = DRIP_SIZE) {
  // Anything stuck mid-send for 15 minutes (for example a timeout) goes back to the queue.
  await q("UPDATE messages SET status='queued' WHERE status='sending' AND attempted_at < now() - interval '15 minutes'");
  const report: Record<Channel, number> = { email: 0, sms: 0 };
  const sending = await reminderSettings();
  for (const channel of ["email", "sms"] as const) {
    if (!sending[channel]) continue; // switched off in Admin > Invitations: messages stay waiting, nothing goes out
    if (channel === "sms" && (!hasFeature("sms") || (!smsReady() && process.env.NODE_ENV === "production"))) continue;
    // The daily cap is Resend-specific (its free plan allows 100 emails a day); texts (Twilio) have no daily cap here.
    const dailyRoom = channel === "email" && sending.dailyCap !== "unlimited" ? sending.dailyCap - (await usedToday(channel)) : Infinity;
    const room = Math.min(sending.hourlyRate - (await usedThisHour(channel)), dailyRoom, maxPerChannel);
    if (room <= 0) continue;
    const claimed = await q<Msg>(
      `UPDATE messages SET status='sending', attempted_at=now()
        WHERE id IN (SELECT id FROM messages WHERE channel=$1 AND status='queued' ORDER BY created_at LIMIT $2 FOR UPDATE SKIP LOCKED)
        RETURNING id, party_id, channel, kind, update_id, event_id`, [channel, room]);
    for (const m of claimed) { await deliver(m); report[channel]++; }
  }
  return report;
}

export type QueueResult = { queued: number; skipped: Record<string, number> };

/** Adds one message per guest and channel, skipping anyone it would not make sense to contact. */
/** window: days to reply (60 or 30) for guests getting their first invitation; guests who already have a date keep it. */
export async function enqueue(partyIds: string[], channels: Channel[], kind: MsgKind, by: string, resend = false, updateId: string | null = null, window: RsvpWindow = 60): Promise<QueueResult> {
  const out: QueueResult = { queued: 0, skipped: {} };
  const skip = (why: string) => { out.skipped[why] = (out.skipped[why] ?? 0) + 1; };
  const batch = `${kind}-${Date.now()}`;
  for (const id of partyIds.slice(0, 1000)) {
    const p = await one<{ status: string; email: string | null; phone: string | null; sms_ok: boolean }>("SELECT status, email, phone, sms_ok FROM parties WHERE id=$1", [id]);
    if (!p) { skip("Guest not found"); continue; }
    if (kind === "reminder" && p.status !== "pending") { skip("Already replied"); continue; }
    if (kind === "update" && p.status === "declined") { skip("Not coming"); continue; }
    for (const ch of channels) {
      if (ch === "email" && !p.email) { skip("No email address"); continue; }
      if (ch === "sms" && !hasFeature("sms")) { skip("Texts are not part of this package"); continue; }
      if (ch === "sms" && kind === "invite") { skip("Invitations go by email only"); continue; }
      if (ch === "sms" && !p.phone) { skip("No mobile number"); continue; }
      if (ch === "sms" && !p.sms_ok) { skip("Has not agreed to texts"); continue; }
      // Only what went to the guest's CURRENT address or number counts as already sent. If their email or phone was
      // corrected, what went to the old one does not, so the invitation can be sent again without the "send again" box.
      const now = ch === "email" ? p.email : p.phone;
      const prior = await one<{ waiting: number; done: number }>(
        `SELECT count(*) FILTER (WHERE status IN ('queued','sending'))::int AS waiting,
                count(*) FILTER (WHERE status='sent' AND coalesce(created_by,'') <> 'automatic' AND (to_addr IS NULL OR lower(to_addr) = lower($5)))::int AS done
           FROM messages WHERE party_id=$1 AND channel=$2 AND kind=$3 AND ($4::uuid IS NULL OR update_id=$4::uuid)`, [id, ch, kind, updateId, now]);
      if (prior?.waiting && kind !== "update") { skip("Already waiting in the queue"); continue; }
      if (kind === "update" && (prior?.waiting || prior?.done)) { skip("Already has this update"); continue; }
      if (kind === "invite" && prior?.done && !resend) { skip("Already invited"); continue; }
      if (kind === "reminder" && (prior?.done ?? 0) >= MAX_REMINDERS) { skip(`Already had ${MAX_REMINDERS} reminders`); continue; }
      if (kind === "invite") await q("UPDATE parties SET rsvp_window=$2 WHERE id=$1 AND rsvp_due IS NULL", [id, cleanWindow(window)]);
      await q("INSERT INTO messages (party_id, channel, kind, batch, created_by, update_id) VALUES ($1,$2,$3,$4,$5,$6)", [id, ch, kind, batch, by, updateId]);
      out.queued++;
    }
  }
  return out;
}
