"use client";
import { useActionState } from "react";
import { eraseNow, saveRetentionRule, type PrivacyState } from "./actions";

const Msg = ({ s }: { s: PrivacyState }) => (
  <>
    {s?.error && <p className="a-err" role="alert">{s.error}</p>}
    {s?.message && <p className="a-ok">{s.message}</p>}
  </>
);

export function RetentionForm({ auto, days }: { auto: boolean; days: number }) {
  const [s, act, pending] = useActionState(saveRetentionRule, undefined);
  return (
    <form action={act} className="a-form">
      <label className="a-check"><input type="checkbox" name="auto" defaultChecked={auto} /> Erase guest data automatically</label>
      <label htmlFor="days">Days after guest access ends</label>
      <input id="days" name="days" type="number" min={30} max={730} defaultValue={days} />
      <button className="a-btn" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
      <Msg s={s} />
    </form>
  );
}

export function EraseForm() {
  const [s, act, pending] = useActionState(eraseNow, undefined);
  return (
    <form action={act} className="a-form" onSubmit={(e) => { if (!confirm("Erase all guest data now? This cannot be undone. Have you downloaded a copy?")) e.preventDefault(); }}>
      <label htmlFor="confirm">Type ERASE to confirm</label>
      <input id="confirm" name="confirm" autoComplete="off" />
      <button className="a-btn danger" disabled={pending}>{pending ? "Erasing…" : "Erase guest data now"}</button>
      <Msg s={s} />
    </form>
  );
}
