import "server-only";
import { q } from "./db";

type Session = { id: string; payment_status?: string; amount_total?: number; customer_details?: { email?: string } };

/** Applies what Stripe tells us about a checkout session. Safe to call more than once for the same event. */
export async function applySession(event: string, s: Session) {
  const email = s.customer_details?.email ?? null;
  if (event === "checkout.session.completed") {
    const status = s.payment_status === "paid" || s.payment_status === "no_payment_required" ? "paid" : "processing";
    await q(`UPDATE gifts SET status=$2, payer_email=coalesce($3,payer_email), amount_cents=coalesce($4,amount_cents),
             paid_at=CASE WHEN $2='paid' THEN coalesce(paid_at, now()) ELSE paid_at END
             WHERE session_id=$1 AND status IN ('started','processing')`, [s.id, status, email, s.amount_total ?? null]);
  } else if (event === "checkout.session.async_payment_succeeded") {
    await q("UPDATE gifts SET status='paid', paid_at=coalesce(paid_at, now()) WHERE session_id=$1", [s.id]);
  } else if (event === "checkout.session.async_payment_failed") {
    await q("UPDATE gifts SET status='failed' WHERE session_id=$1 AND status<>'paid'", [s.id]);
  } else if (event === "checkout.session.expired") {
    await q("UPDATE gifts SET status='expired' WHERE session_id=$1 AND status='started'", [s.id]);
  }
}
