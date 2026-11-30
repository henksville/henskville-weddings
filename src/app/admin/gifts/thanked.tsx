"use client";
import { useTransition } from "react";
import { setThanked } from "./actions";

export function ThankedBox({ id, thanked }: { id: string; thanked: boolean }) {
  const [pending, start] = useTransition();
  return (
    <label className="a-check">
      <input type="checkbox" defaultChecked={thanked} disabled={pending} onChange={(e) => { const v = e.target.checked; start(() => setThanked(id, v)); }} />
      {pending ? "Saving…" : "Sent a thank-you"}
    </label>
  );
}
