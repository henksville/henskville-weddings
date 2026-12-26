import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { currentAdmin } from "@/lib/auth";
import { usedThisHour, usedToday } from "@/lib/queue";
import { smsReady } from "@/lib/sms";
import { DRIP_SIZE } from "@/lib/templates";
import { lastFirstLabel } from "@/lib/guestcore";
import { reminderSettings } from "@/lib/reminders";
import { addDays, REMINDER_SCHEDULES, todayCentral } from "@/lib/deadline";
import { AutoReminders, RateControls, SendingSwitch } from "./auto";
import { AdminNav } from "../nav";
import { InvitePicker, QueueButtons, type Row } from "./picker";
import { TZ } from "@/lib/tz";
import { getSettings } from "@/lib/settings";
import { brandOf } from "@/lib/settings-core";
import { getContent } from "@/lib/content";
import { chaptersFor } from "@/lib/content-defaults";
import { hasFeature } from "@/lib/plans";

export default function InvitesPage() {
  return (
    <main className="a-wide">
      <AdminNav active="invites" />
      <h1>Invitations</h1>
      <p className="a-note">Choose guests, then send their personal invitation, a reminder, or your own update. Invitations go by email; reminders and updates can also go by text to guests who agreed to texts when they replied. Messages go out {DRIP_SIZE} at a time, about once a minute, up to the hourly rate and daily cap set below.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Body /></Suspense>
    </main>
  );
}

const when = (d: string | null) => d ? new Date(d).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";

async function Body() {
  await connection();
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (me.role === "planner") return <p className="a-warn">Only Owners and Admins can send invitations.</p>;

  const raw = await q<Row & { people: { title?: string; first: string; last: string }[] | null }>(
    `SELECT p.id, p.label, p.status, p.ceremony, (SELECT json_agg(json_build_object('title', title, 'first', first_name, 'last', last_name) ORDER BY position) FROM party_members WHERE party_id=p.id) AS people, (SELECT last_name FROM party_members WHERE party_id=p.id ORDER BY position LIMIT 1) AS last_name, (SELECT first_name FROM party_members WHERE party_id=p.id ORDER BY position LIMIT 1) AS first_name, p.rsvp_due, p.email IS NOT NULL AS has_email, p.phone IS NOT NULL AS has_phone, p.sms_ok,
            count(m.id) FILTER (WHERE m.kind='invite' AND m.status='sent')::int AS invites,
            count(m.id) FILTER (WHERE m.kind='reminder' AND m.status='sent' AND coalesce(m.created_by,'') <> 'automatic')::int AS reminders,
            count(m.id) FILTER (WHERE m.status IN ('queued','sending'))::int AS waiting,
            max(m.sent_at) AS last_sent
       FROM parties p LEFT JOIN messages m ON m.party_id = p.id GROUP BY p.id ORDER BY lower((SELECT last_name FROM party_members WHERE party_id=p.id ORDER BY position LIMIT 1)), lower((SELECT first_name FROM party_members WHERE party_id=p.id ORDER BY position LIMIT 1))`);
  const counts = await q<{ channel: string; status: string; n: number }>("SELECT channel, status, count(*)::int AS n FROM messages GROUP BY channel, status");
  const c = (ch: string, st: string) => counts.find((x) => x.channel === ch && x.status === st)?.n ?? 0;
  const settings = await reminderSettings();
  const used = { email: await usedThisHour("email"), sms: await usedThisHour("sms") };
  const usedEmailToday = await usedToday("email");
  const emailAtCap = settings.dailyCap !== "unlimited" && usedEmailToday >= settings.dailyCap;
  const rows: Row[] = raw.map(({ people, ...r }) => ({ ...r, name: lastFirstLabel(people ?? []) || r.label }));
  const updates = await q<{ id: string; subject: string | null; sms: string | null; channels: string; created_by: string | null; created_at: string; sent: number; waiting: number }>(
    `SELECT u.id, u.subject, u.sms, u.channels, u.created_by, u.created_at,
            count(m.id) FILTER (WHERE m.status='sent')::int AS sent, count(m.id) FILTER (WHERE m.status IN ('queued','sending'))::int AS waiting
       FROM updates u LEFT JOIN messages m ON m.update_id=u.id GROUP BY u.id ORDER BY u.created_at DESC LIMIT 30`);
  const waiting = c("email", "queued") + c("sms", "queued");
  const [site, content] = await Promise.all([getSettings(), getContent()]);
  const smsFeature = hasFeature("sms"), autoOn = hasFeature("autoReminders");
  const today = todayCentral(), inWeek = addDays(today, 7);
  const pend = rows.filter((r) => r.status === "pending" && r.rsvp_due).map((r) => r.rsvp_due!);
  const autoSent = await q<{ n: number }>("SELECT count(*)::int AS n FROM messages WHERE created_by='automatic' AND status='sent'");
  const dl = { open: pend.filter((d) => d >= today).length, week: pend.filter((d) => d >= today && d <= inWeek).length,
    missed: pend.filter((d) => d < today).length, auto: autoSent[0]?.n ?? 0 };

  return (
    <>
      <div className="a-kpis">
        <div className="a-kpi"><b>{c("email", "sent")}</b><span>Emails sent</span></div>
        <div className="a-kpi"><b>{c("sms", "sent")}</b><span>Texts sent</span></div>
        <div className="a-kpi"><b>{waiting}</b><span>Waiting to send</span></div>
        <div className="a-kpi"><b>{c("email", "failed") + c("sms", "failed")}</b><span>Failed</span></div>
      </div>

      <section className="a-panel">
        <h2>This hour</h2>
        <div className="a-meter"><i style={{ width: `${(used.email / settings.hourlyRate) * 100}%` }} /></div>
        <p className="a-note">Email: {used.email} of {settings.hourlyRate} used{c("email", "queued") ? ` · ${c("email", "queued")} waiting, about ${Math.ceil(c("email", "queued") / settings.hourlyRate)} hour(s) to send` : ""}</p>
        <div className="a-meter"><i style={{ width: `${(used.sms / settings.hourlyRate) * 100}%` }} /></div>
        {smsFeature && <p className="a-note">Text: {used.sms} of {settings.hourlyRate} used{c("sms", "queued") ? ` · ${c("sms", "queued")} waiting` : ""}
          {!smsReady() && " · Texts are not connected yet."}</p>}
        <QueueButtons hasWaiting={waiting > 0} />
      </section>

      <section className="a-panel">
        <h2>Choose guests</h2>
        <InvitePicker rows={rows} smsOn={smsReady() || process.env.NODE_ENV !== "production"} smsFeature={smsFeature} autoReminders={autoOn}
          brand={brandOf(site)} listName={site.restricted.enabled ? site.restricted.name : null} menu={site.menu.enabled} checkin={hasFeature("checkin")}
          sampleEvents={chaptersFor(content, true).map((ch) => ({ title: ch.title, date: ch.date }))} emailAtCap={emailAtCap} />
      </section>

      <section className="a-panel">
        <h2>Sending switches</h2>
        <p className="a-note">Turn all sending on or off{smsFeature ? ", separately for email and text" : ""}. This covers invitations, automatic reminders and the QR entry passes. While a switch is off, nothing goes out on that channel and anything already waiting stays in the queue until you turn it back on.</p>
        <SendingSwitch channel="email" on={settings.email} hint="Emails are being sent." offNote="Emails are on hold. Nothing is emailed, and automatic emails (reminders, entry passes) wait until you turn this on." />
        {smsFeature && <SendingSwitch channel="sms" on={settings.sms} hint={smsReady() ? "Text messages are being sent." : "On, but texts are not connected yet (Twilio is not set up), so none will go out."} offNote="Text messages are on hold. Nothing is texted, including the QR entry pass. Turn this on once your text number is approved." />}
      </section>

      <section className="a-panel">
        <h2>Sending rate</h2>
        <RateControls hourlyRate={settings.hourlyRate} dailyCap={settings.dailyCap} canUnlimited={me.role === "owner" || me.role === "platform"} usedToday={usedEmailToday} atCap={emailAtCap} />
      </section>

      <section className="a-panel">
        <h2>Reply-by dates and automatic reminders</h2>
        <p className="a-note">When you send an invitation you choose whether the guest has 60 days to reply (the usual) or 30 days (for late invitations), counted from the day their first invitation is sent. The date is in their invitation and on their RSVP page. After it passes they can no longer reply on the website; you can give anyone a new date on their guest page.</p>
        {autoOn ? <p className="a-note">Guests who have not replied get automatic reminders: with 60 days, {REMINDER_SCHEDULES[60].length} reminders, {REMINDER_SCHEDULES[60].join(", ")} days before their date; with 30 days, {REMINDER_SCHEDULES[30].length} reminders, {REMINDER_SCHEDULES[30].join(", ")} days before. They go by email{smsFeature ? (smsReady() ? " and text, to guests who agreed to texts" : " (and by text too once texts are connected)") : ""}. They go out between 9am and 7pm local time and stop as soon as the guest replies.</p>
          : <p className="a-note">Send reminders yourself below to guests who have not replied. Automatic reminders are part of the Signature package.</p>}
        <div className="a-kpis">
          <div className="a-kpi"><b>{dl.open}</b><span>Waiting for a reply</span></div>
          <div className="a-kpi"><b>{dl.week}</b><span>Date is within 7 days</span></div>
          <div className="a-kpi"><b>{dl.missed}</b><span>Missed their date</span></div>
          {autoOn && <div className="a-kpi"><b>{dl.auto}</b><span>Automatic reminders sent</span></div>}
        </div>
        {autoOn && <AutoReminders on={settings.auto} />}
      </section>

      {updates.length > 0 && (
        <section className="a-panel">
          <h2>Updates you have sent</h2>
          <div className="a-table-wrap">
            <table className="a-table">
              <thead><tr><th>Update</th><th>By</th><th>Sent</th><th>Waiting</th><th>Written</th></tr></thead>
              <tbody>
                {updates.map((u) => (
                  <tr key={u.id}>
                    <td data-label="Update"><b>{u.subject ?? "Text message"}</b>{u.sms && <><br /><small className="a-note">Text: {u.sms}</small></>}</td>
                    <td data-label="By">{u.channels.replace("+", " and ").replace("sms", "text")}</td>
                    <td data-label="Sent">{u.sent}</td>
                    <td data-label="Waiting">{u.waiting}</td>
                    <td data-label="Written">{when(u.created_at)}{u.created_by && <><br /><small className="a-note">{u.created_by}</small></>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
