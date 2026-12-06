"use client";
import { useEffect, useId, useRef } from "react";
import { useFormStatus } from "react-dom";

/**
 * A "Sign out" button that asks first. Only "Yes, sign out" signs you out; "Stay signed in" has the focus,
 * so a stray Enter or Escape keeps you in. Used by the guest pages and the admin dashboard.
 */
export function SignOutButton({ action, triggerClass, buttonClass, message }: { action: () => Promise<void>; triggerClass: string; buttonClass: "g-btn" | "a-btn"; message: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  // Close it if the page is left or hidden, so it is never still open on the way back.
  useEffect(() => {
    const d = ref.current;
    return () => d?.close();
  }, []);
  return (
    <>
      <button type="button" className={triggerClass} aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>Sign out</button>
      <dialog ref={ref} className="confirm" aria-labelledby={title} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div className="confirm-in">
          <h2 id={title}>Sign out?</h2>
          <p>{message}</p>
          <div className="confirm-actions">
            <button type="button" className={`${buttonClass} ghost`} autoFocus onClick={() => ref.current?.close()}>Stay signed in</button>
            <form action={action}><Confirm className={buttonClass} /></form>
          </div>
        </div>
      </dialog>
    </>
  );
}

function Confirm({ className }: { className: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending}>{pending ? "Signing out…" : "Yes, sign out"}</button>;
}
