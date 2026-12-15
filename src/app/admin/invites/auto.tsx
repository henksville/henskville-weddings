"use client";
import { useTransition } from "react";
import { setAutoReminders, setDailyCap, setHourlyRate, setSending } from "./actions";
import { HOURLY_RATES, type DailyCap, type HourlyRate } from "@/lib/templates";

/** On/off switch for the automatic RSVP reminders. */
export function AutoReminders({ on }: { on: boolean }) {
  const [busy, start] = useTransition();
  return (
    <label className="a-check">
      <input type="checkbox" defaultChecked={on} disabled={busy} onChange={(e) => {
        const fd = new FormData();
        if (e.target.checked) fd.set("auto", "on");
        start(() => setAutoReminders(fd));
      }} /> Send automatic reminders {busy ? "(saving…)" : on ? "(on)" : "(off: no automatic reminders will go out)"}
    </label>
  );
}

/** One switch for everything sent by email or by text: invitations, reminders, entry passes. Off = messages wait and nothing goes out. */
export function SendingSwitch({ channel, on, offNote, hint }: { channel: "email" | "sms"; on: boolean; offNote: string; hint?: string }) {
  const [busy, start] = useTransition();
  const label = channel === "email" ? "Send emails" : "Send text messages";
  return (
    <div>
      <label className="a-check">
        <input type="checkbox" defaultChecked={on} disabled={busy} onChange={(e) => start(() => setSending(channel, e.target.checked))} />
        <b>{label}</b> {busy ? "(saving…)" : on ? "(on)" : "(off)"}
      </label>
      <p className="a-note" style={{ margin: ".1rem 0 .8rem 1.6rem" }}>{on ? hint : offNote}</p>
    </div>
  );
}

/**
 * How fast messages go out: the hourly rate, and (email only) the daily cap. Emails and texts still trickle out
 * 10 at a time about once a minute either way; these just set the ceiling that pacing stops at.
 */
export function RateControls({ hourlyRate, dailyCap, canUnlimited, usedToday, atCap }:
  { hourlyRate: HourlyRate; dailyCap: DailyCap; canUnlimited: boolean; usedToday: number; atCap: boolean }) {
  const [busy, start] = useTransition();
  const rate = (fd: FormData) => start(() => setHourlyRate(fd));
  const cap = (fd: FormData) => start(() => setDailyCap(fd));
  return (
    <div>
      <p className="a-note" style={{ marginTop: 0 }}>How many emails and texts go out an hour.</p>
      <div className="a-row-actions">
        {HOURLY_RATES.map((r) => (
          <button key={r} type="button" disabled={busy} className={hourlyRate === r ? "a-btn" : "a-btn ghost"}
            onClick={() => { const fd = new FormData(); fd.set("hourlyRate", String(r)); rate(fd); }}>{r}/hour</button>
        ))}
      </div>
      <p className="a-note">Resend&rsquo;s free plan allows 100 emails a day; the cap below keeps this site under it.</p>
      <div className="a-row-actions">
        <button type="button" disabled={busy} className={dailyCap === 100 ? "a-btn" : "a-btn ghost"}
          onClick={() => { const fd = new FormData(); fd.set("dailyCap", "100"); cap(fd); }}>100 emails/day</button>
        {canUnlimited && (
          <button type="button" disabled={busy} className={dailyCap === "unlimited" ? "a-btn" : "a-btn ghost"}
            onClick={() => { const fd = new FormData(); fd.set("dailyCap", "unlimited"); cap(fd); }}>Unlimited (once Resend is Pro or higher)</button>
        )}
      </div>
      {dailyCap !== "unlimited" && (
        <p className="a-note">Email: {usedToday} of {dailyCap} sent today{atCap ? " — today's cap is reached; sending resumes after midnight." : "."}</p>
      )}
    </div>
  );
}
