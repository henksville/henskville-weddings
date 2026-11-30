"use client";
import { useActionState, useState, useTransition } from "react";
import { titleOptions } from "@/lib/titles";
import { addTitle, removeTitle, setMemberTitle } from "./actions";

/** One person's title in the guest list. Saves as soon as it is changed. */
export function TitleSelect({ memberId, name, value, titles }: { memberId: string; name: string; value: string; titles: string[] }) {
  const [v, setV] = useState(value);
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");
  const [, start] = useTransition();
  return (
    <label className="a-tsel">
      <select value={v} aria-label={`Title for ${name}`} onChange={(e) => {
        const t = e.target.value;
        setV(t); setState("saving");
        start(async () => { const r = await setMemberTitle(memberId, t); setState(r.ok ? "saved" : "error"); });
      }}>
        <option value="">No title</option>
        {titleOptions(titles, v).map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <span>{name}</span>
      {state === "saving" && <small>Saving…</small>}
      {state === "saved" && <small>Saved</small>}
      {state === "error" && <small className="a-err">Not saved</small>}
    </label>
  );
}

/** The list of titles offered in the dropdowns, with add and remove. */
export function TitleManager({ titles }: { titles: string[] }) {
  const [s, act, pending] = useActionState(addTitle, undefined);
  const [busy, start] = useTransition();
  return (
    <>
      <ul className="a-chips">
        {titles.map((t) => (
          <li key={t}>{t}
            <button type="button" disabled={busy} aria-label={`Remove ${t}`} title={`Remove ${t}`}
              onClick={() => { if (confirm(`Remove "${t}" from the list? Guests who already have it keep it.`)) start(() => removeTitle(t)); }}>&times;</button>
          </li>
        ))}
        {!titles.length && <li className="a-note">No titles yet.</li>}
      </ul>
      <form action={act} className="a-inline a-form">
        <div><label htmlFor="newtitle">Add a custom title</label><input id="newtitle" name="title" maxLength={30} placeholder="e.g. Chief, Nze, Lolo" /></div>
        <button className="a-btn ghost" disabled={pending}>{pending ? "Adding…" : "Add title"}</button>
      </form>
      {s?.error && <p className="a-err">{s.error}</p>}
      {s?.message && <p className="a-ok">{s.message}</p>}
    </>
  );
}
