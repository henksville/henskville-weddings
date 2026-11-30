"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import {
  requestCode, verifyCode, demoSignIn, verifyMfa, confirmSetup, generateRecoveryCodes, addAdmin, changeRole, removeAdmin, resetTwoStep, type FormState,
} from "./actions";

const Err = ({ s }: { s: FormState }) => (s?.error ? <p className="a-err" role="alert">{s.error}</p> : null);

/** Sales demos only: the shared demo email and password from the client's Theodunzes Designs account. */
export function DemoLoginForm() {
  const [s, act, pending] = useActionState(demoSignIn, undefined);
  return (
    <form action={act} className="a-form">
      <label htmlFor="demail">Demo admin email</label>
      <input id="demail" name="email" type="email" autoComplete="off" required autoFocus />
      <label htmlFor="dpw">Demo password</label>
      <input id="dpw" name="password" type="password" autoComplete="off" required />
      <Err s={s} />
      <button className="a-btn" disabled={pending}>{pending ? "Signing in…" : "Sign in to the demo"}</button>
    </form>
  );
}

export function LoginForm({ locked }: { locked?: boolean }) {
  const [s1, sendCode, sending] = useActionState(requestCode, undefined);
  const [s2, checkCode, checking] = useActionState(verifyCode, undefined);
  const [restart, setRestart] = useState(0);
  const onCode = restart === 0 && (s2 ? s2.step === "code" : s1?.step === "code");
  const email = s2?.email || s1?.email || "";

  if (!onCode) {
    return (
      <form action={(fd) => { setRestart(0); return sendCode(fd); }} className="a-form">
        {locked && <p className="a-err">Too many wrong codes. For safety, please start again.</p>}
        <label htmlFor="email">Admin email</label>
        <input id="email" name="email" type="email" autoComplete="email" required defaultValue={email} autoFocus />
        <Err s={s1} />
        <button className="a-btn" disabled={sending}>{sending ? "Sending…" : "Email me a sign-in code"}</button>
      </form>
    );
  }
  return (
    <form action={checkCode} className="a-form">
      <p className="a-note">{s1?.message}</p>
      <input type="hidden" name="email" value={email} />
      <label htmlFor="code">6-digit code</label>
      <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus className="a-code" />
      <Err s={s2} />
      <button className="a-btn" disabled={checking}>{checking ? "Checking…" : "Continue"}</button>
      <button type="button" className="a-link" onClick={() => setRestart((n) => n + 1)}>Use a different email or send a new code</button>
    </form>
  );
}

export function MfaForm() {
  const [s, act, pending] = useActionState(verifyMfa, undefined);
  const [recovery, setRecovery] = useState(false);
  return (
    <form action={act} className="a-form">
      <label htmlFor="code">{recovery ? "Recovery code" : "Code from your authenticator app"}</label>
      {recovery
        ? <input id="code" name="code" autoComplete="off" placeholder="XXXX-XXXX" required autoFocus className="a-code" />
        : <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus className="a-code" />}
      <Err s={s} />
      <button className="a-btn" disabled={pending}>{pending ? "Checking…" : "Sign in"}</button>
      <button type="button" className="a-link" onClick={() => setRecovery(!recovery)}>
        {recovery ? "Use my authenticator app instead" : "Lost your phone? Use a recovery code"}
      </button>
    </form>
  );
}

export function SetupForm() {
  const [s, act, pending] = useActionState(confirmSetup, undefined);
  return (
    <form action={act} className="a-form">
      <label htmlFor="code">Enter the 6-digit code your app shows</label>
      <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required className="a-code" />
      <Err s={s} />
      <button className="a-btn" disabled={pending}>{pending ? "Checking…" : "Turn on two-step sign-in"}</button>
    </form>
  );
}

export function RecoveryForm({ hasCodes }: { hasCodes: boolean }) {
  const [s, act, pending] = useActionState(generateRecoveryCodes, undefined);
  if (s?.ok && s.codes) {
    return (
      <div className="a-form">
        <ul className="a-codes">{s.codes.map((c) => <li key={c}>{c}</li>)}</ul>
        <p className="a-note">Save these now. They will not be shown again. Each one works once.</p>
        <button type="button" className="a-btn ghost" onClick={() => navigator.clipboard?.writeText(s.codes!.join("\n"))}>Copy codes</button>
        <Link className="a-btn" href="/admin">I have saved them. Continue</Link>
      </div>
    );
  }
  return (
    <form action={act} className="a-form" onSubmit={(e) => { if (hasCodes && !confirm("This replaces your existing recovery codes. Continue?")) e.preventDefault(); }}>
      <button className="a-btn" disabled={pending}>{pending ? "Creating…" : hasCodes ? "Replace my recovery codes" : "Show my recovery codes"}</button>
      {hasCodes && <Link className="a-link" href="/admin">Back to the dashboard</Link>}
    </form>
  );
}

export function AddAdminForm() {
  const [s, act, pending] = useActionState(addAdmin, undefined);
  return (
    <form action={act} className="a-form a-inline" key={s?.ok ? s.message : "form"}>
      <div><label htmlFor="na">Name (optional)</label><input id="na" name="name" /></div>
      <div><label htmlFor="ne">Email</label><input id="ne" name="email" type="email" required /></div>
      <div><label htmlFor="nr">Role</label>
        <select id="nr" name="role" defaultValue="planner">
          <option value="planner">Planner</option><option value="admin">Admin</option><option value="owner">Owner</option>
        </select></div>
      <button className="a-btn" disabled={pending}>{pending ? "Adding…" : "Add and send invite"}</button>
      <Err s={s} />
      {s?.message && <p className="a-ok">{s.message}</p>}
    </form>
  );
}

export function AdminRowActions({ id, role, email }: { id: string; role: string; email: string }) {
  return (
    <div className="a-row-actions">
      <form action={changeRole}>
        <input type="hidden" name="id" value={id} />
        <select name="role" defaultValue={role} onChange={(e) => e.currentTarget.form?.requestSubmit()} aria-label={`Role for ${email}`}>
          <option value="owner">Owner</option><option value="admin">Admin</option><option value="planner">Planner</option>
        </select>
      </form>
      <form action={resetTwoStep} onSubmit={(e) => { if (!confirm(`Reset two-step sign-in for ${email}? They will set it up again at their next sign-in.`)) e.preventDefault(); }}>
        <input type="hidden" name="id" value={id} /><button className="a-link">Reset two-step</button>
      </form>
      <form action={removeAdmin} onSubmit={(e) => { if (!confirm(`Remove ${email} as an admin? They will be signed out immediately.`)) e.preventDefault(); }}>
        <input type="hidden" name="id" value={id} /><button className="a-link danger">Remove</button>
      </form>
    </div>
  );
}
