"use client";
import { useActionState, useState } from "react";
import { GIFT_MAX, GIFT_MIN, GIFT_PRESETS } from "@/lib/stripe-core";
import { startGift } from "../actions";

export function GiftForm({ couple }: { couple: string }) {
  const [s, act, pending] = useActionState(startGift, undefined);
  const [amount, setAmount] = useState("100");
  const [other, setOther] = useState(false);
  return (
    <form action={act} className="g-gift">
      <div className="g-amounts" role="group" aria-label="Gift amount">
        {GIFT_PRESETS.map((a) => (
          <button type="button" key={a} className={!other && amount === String(a) ? "on" : ""} onClick={() => { setOther(false); setAmount(String(a)); }}>${a}</button>
        ))}
        <button type="button" className={other ? "on" : ""} onClick={() => { setOther(true); setAmount(""); }}>Other</button>
      </div>
      {other && (
        <div className="g-field"><label htmlFor="amt">Amount in dollars (${GIFT_MIN}–${GIFT_MAX.toLocaleString()})</label>
          <input id="amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 150" autoFocus /></div>
      )}
      <input type="hidden" name="amount" value={amount} />
      <div className="g-field"><label htmlFor="gnote">A note for {couple} (optional)</label>
        <textarea id="gnote" name="note" rows={2} maxLength={300} /></div>
      {s?.error && <p className="g-err" role="alert">{s.error}</p>}
      <button className="g-btn" disabled={pending || !amount}>{pending ? "Opening secure checkout…" : `Send ${amount ? `$${amount}` : "a gift"} by card`}</button>
      <p className="g-small">You will finish on Stripe&rsquo;s secure page. Card details never pass through this website.</p>
    </form>
  );
}
