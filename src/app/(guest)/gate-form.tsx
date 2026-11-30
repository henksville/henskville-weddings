"use client";
import { useActionState } from "react";
import { guestSignIn } from "./actions";

export function GateForm() {
  const [s, act, pending] = useActionState(guestSignIn, undefined);
  return (
    <form action={act} className="g-gate">
      <label htmlFor="pw">Your personal password</label>
      <input id="pw" name="password" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="e.g. ADANWOS-7K4Q" required />
      {s?.error && <p className="g-err" role="alert">{s.error}</p>}
      <button className="g-btn" disabled={pending}>{pending ? "Opening…" : "Open my invitation"}</button>
      <p className="g-small">You will find it on your invitation card, email or text message.</p>
    </form>
  );
}
