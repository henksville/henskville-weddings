"use client";
import { useActionState } from "react";
import { setDeadline } from "./actions";

/** Change one guest's reply-by date. */
export function DeadlineForm({ id, due }: { id: string; due: string | null }) {
  const [s, act, pending] = useActionState(setDeadline, undefined);
  return (
    <form action={act} className="a-form">
      <input type="hidden" name="id" value={id} />
      <div className="a-inline">
        <div><label htmlFor="due">{due ? "Change reply-by date" : "Set a reply-by date"}</label><input id="due" name="due" type="date" defaultValue={due ?? ""} required /></div>
        <button className="a-btn ghost" disabled={pending}>{pending ? "Saving…" : "Save date"}</button>
      </div>
      {s?.error && <p className="a-err">{s.error}</p>}
      {s?.message && <p className="a-ok">{s.message}</p>}
    </form>
  );
}
