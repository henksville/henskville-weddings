"use client";
import { useTransition } from "react";
import { setAutoReminders, setSending } from "./actions";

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
