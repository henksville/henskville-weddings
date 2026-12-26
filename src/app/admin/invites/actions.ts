"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, one } from "@/lib/db";
import { audit, currentAdmin } from "@/lib/auth";
import { enqueue, processQueue, type MsgKind } from "@/lib/queue";
import { smsReady } from "@/lib/sms";
import { reminderSettings, saveReminderSettings } from "@/lib/reminders";
import { cleanWindow } from "@/lib/deadline";
import { cleanDailyCap, cleanHourlyRate, DRIP_SIZE } from "@/lib/templates";
import { updateError, type Channel } from "@/lib/templates";
import { getSettings } from "@/lib/settings";
import { brandOf } from "@/lib/settings-core";
import { hasFeature } from "@/lib/plans";
import { requireFeature } from "@/lib/features";
import { demoBlocked } from "@/lib/demo";

export type InviteState = { ok?: boolean; error?: string; message?: string } | undefined;

async function sender() {
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (me.role === "planner") throw new Error("Only Owners and Admins can send invitations.");
  return me;
}

export async function queueMessages(_: InviteState, fd: FormData): Promise<InviteState> {
  const me = await sender();
  const blocked = demoBlocked();
  if (blocked) return { error: `${blocked} Invitations, reminders and updates are not sent from a demo.` };
  let ids: string[] = [];
  try { ids = JSON.parse(String(fd.get("ids") || "[]")).filter((x: unknown) => typeof x === "string"); } catch {}
  const k = String(fd.get("kind"));
  const kind: MsgKind = k === "reminder" || k === "update" ? k : "invite";
  const channels = (["email", "sms"] as Channel[]).filter((c) => fd.get(c) === "on" && !(c === "sms" && kind === "invite"));
  if (!ids.length) return { error: "Please tick at least one guest." };
  if (!channels.length) return { error: kind === "invite" ? "Please choose email. Invitations are not sent by text, because guests agree to texts when they reply." : "Please choose email, text message, or both." };
  if (channels.includes("sms") && !hasFeature("sms")) return { error: "Text messages are not part of this package." };
  if (channels.includes("sms") && !smsReady() && process.env.NODE_ENV === "production") {
    return { error: "Text messages are not connected yet. Add the Twilio settings in Vercel once your number is approved, or send by email only." };
  }
  const sw = await reminderSettings();
  if (channels.includes("sms") && !sw.sms) return { error: "Texts are switched off. Turn on \"Send text messages\" at the top of this page first." };
  if (channels.includes("email") && !sw.email) return { error: "Emails are switched off. Turn on \"Send emails\" at the top of this page first." };
  let updateId: string | null = null;
  if (kind === "update") {
    const u = { subject: String(fd.get("subject") || ""), body: String(fd.get("body") || ""), sms: String(fd.get("smsBody") || ""), includePassword: fd.get("includePassword") === "on", includePass: fd.get("includePass") === "on" && hasFeature("checkin") };
    const err = updateError(brandOf(await getSettings()), u, channels);
    if (err) return { error: err };
    const row = await one<{ id: string }>(
      "INSERT INTO updates (subject, body, sms, include_password, include_pass, channels, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id",
      [channels.includes("email") ? u.subject.trim() : null, channels.includes("email") ? u.body.trim() : null, channels.includes("sms") ? u.sms.trim() : null, u.includePassword, u.includePass, channels.join("+"), me.email]);
    updateId = row!.id;
  }
  const r = await enqueue(ids, channels, kind, me.email, fd.get("resend") === "on", updateId, cleanWindow(fd.get("window")));
  if (updateId && !r.queued) await q("DELETE FROM updates WHERE id=$1", [updateId]); // nobody to send it to
  await audit(me, "messages.queued", { kind, channels: channels.join("+"), queued: r.queued });
  const sent = r.queued ? await processQueue(DRIP_SIZE) : { email: 0, sms: 0 };
  revalidatePath("/admin/invites");
  const skipped = Object.entries(r.skipped).map(([why, n]) => `${n} ${why.toLowerCase()}`).join(", ");
  return {
    ok: r.queued > 0,
    message: `Queued ${r.queued} message${r.queued === 1 ? "" : "s"}. Sent ${sent.email + sent.sms} now; the rest go out automatically, ${DRIP_SIZE} at a time about once a minute, up to ${sw.hourlyRate} emails and ${sw.hourlyRate} texts an hour` +
      (sw.dailyCap !== "unlimited" ? `, and ${sw.dailyCap} emails a day` : "") + "." +
      (skipped ? ` Skipped: ${skipped}.` : ""),
  };
}

/** Turns the automatic RSVP reminders on or off for everyone. */
export async function setAutoReminders(fd: FormData) {
  requireFeature("autoReminders");
  const me = await sender();
  const auto = fd.get("auto") === "on";
  await saveReminderSettings({ auto }, me.email);
  await audit(me, auto ? "reminders.auto_on" : "reminders.auto_off", {});
  revalidatePath("/admin/invites");
}

export async function sendNow(): Promise<InviteState> {
  const me = await sender();
  if (demoBlocked()) return { error: demoBlocked()! };
  const sent = await processQueue(DRIP_SIZE);
  await audit(me, "messages.sent_now", sent);
  revalidatePath("/admin/invites");
  return { ok: true, message: `Sent ${sent.email} email${sent.email === 1 ? "" : "s"} and ${sent.sms} text${sent.sms === 1 ? "" : "s"}. Up to ${DRIP_SIZE} at a time; the rest keep going automatically.` };
}

export async function cancelQueued(): Promise<InviteState> {
  const me = await sender();
  const rows = await q<{ id: string }>("UPDATE messages SET status='cancelled' WHERE status='queued' RETURNING id");
  await audit(me, "messages.cancelled", { count: rows.length });
  revalidatePath("/admin/invites");
  return { ok: true, message: `Cancelled ${rows.length} waiting message${rows.length === 1 ? "" : "s"}.` };
}

/** Switches all sending on or off for one channel: automatic reminders, entry passes, invitations, everything. */
export async function setSending(channel: "email" | "sms", on: boolean) {
  const me = await sender();
  if (demoBlocked()) return;
  if (channel !== "email" && channel !== "sms") return;
  if (channel === "sms") requireFeature("sms");
  await saveReminderSettings({ [channel]: on }, me.email);
  await audit(me, `sending.${channel}_${on ? "on" : "off"}`, {});
  revalidatePath("/admin/invites");
}

/** How many emails/texts go out an hour (50 or 100), on top of the DRIP_SIZE-at-a-time pacing. */
export async function setHourlyRate(fd: FormData) {
  const me = await sender();
  const rate = cleanHourlyRate(fd.get("hourlyRate"));
  await saveReminderSettings({ hourlyRate: rate }, me.email);
  await audit(me, "sending.hourly_rate", { rate });
  revalidatePath("/admin/invites");
}

/** The email daily cap (Resend's free-plan limit). Only an owner or Henksville support may remove it ("Unlimited", once Resend is upgraded). */
export async function setDailyCap(fd: FormData) {
  const me = await sender();
  const wantsUnlimited = fd.get("dailyCap") === "unlimited";
  if (wantsUnlimited && me.role !== "owner" && me.role !== "platform") throw new Error("Only the owner can remove the daily email cap.");
  const cap = cleanDailyCap(fd.get("dailyCap"));
  await saveReminderSettings({ dailyCap: cap }, me.email);
  await audit(me, "sending.daily_cap", { cap });
  revalidatePath("/admin/invites");
}
