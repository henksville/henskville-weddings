"use client";
import { useTransition } from "react";
import { setAutoReminders } from "./actions";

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
