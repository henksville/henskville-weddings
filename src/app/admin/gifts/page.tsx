import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { can, currentAdmin } from "@/lib/auth";
import { stripeReady, stripeTestMode } from "@/lib/stripe";
import { dollars } from "@/lib/stripe-core";
import { AdminNav } from "../nav";
import { ThankedBox } from "./thanked";
import { TZ } from "@/lib/tz";
import { requireFeature } from "@/lib/features";

export default function GiftsPage() {
  return (
    <main className="a-wide">
      <AdminNav active="gifts" />
      <h1>Gifts</h1>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Body /></Suspense>
    </main>
  );
}

type Gift = { id: string; from_label: string | null; amount_cents: number; note: string | null; status: string; payer_email: string | null; thanked: boolean; test_mode: boolean; created_at: string; paid_at: string | null };
const when = (d: string | null) => d ? new Date(d).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";
const STATUS: Record<string, string> = { paid: "Received", processing: "Bank payment clearing", started: "Not completed", failed: "Failed", expired: "Abandoned" };

async function Body() {
  await connection();
  requireFeature("gifts");
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (!can.managePayments(me.role)) return <p className="a-warn">Only Owners can see gifts.</p>;
  const gifts = await q<Gift>("SELECT * FROM gifts WHERE status IN ('paid','processing','failed') ORDER BY created_at DESC LIMIT 500");
  const live = gifts.filter((g) => !g.test_mode);
  const sum = (list: Gift[]) => list.filter((g) => g.status === "paid").reduce((a, g) => a + g.amount_cents, 0);

  return (
    <>
      {!stripeReady() && <p className="a-warn">Stripe is not connected yet, so card gifts are switched off on the With Love page.</p>}
      {stripeTestMode() && <p className="a-warn">Stripe is in <b>test mode</b>: payments use test cards and no real money moves. Switch to your live key when you are ready.</p>}
      <div className="a-kpis">
        <div className="a-kpi"><b>{dollars(sum(live))}</b><span>Received by card or bank</span></div>
        <div className="a-kpi"><b>{live.filter((g) => g.status === "paid").length}</b><span>Gifts</span></div>
        <div className="a-kpi"><b>{live.filter((g) => g.status === "paid" && !g.thanked).length}</b><span>Still to thank</span></div>
      </div>
      <p className="a-note">Amounts are before Stripe&rsquo;s fees. Payouts and bank deposits are in your Stripe dashboard. Zelle, Venmo and Cash App gifts go straight to you and are not listed here.</p>
      <section className="a-panel">
        <div className="a-table-wrap">
          <table className="a-table">
            <thead><tr><th>From</th><th>Amount</th><th>Note</th><th>Status</th><th>Date</th><th>Thanked</th></tr></thead>
            <tbody>
              {gifts.map((g) => (
                <tr key={g.id}>
                  <td data-label="From"><b>{g.from_label ?? "Guest"}</b>{g.payer_email && <><br /><small>{g.payer_email}</small></>}{g.test_mode && <small className="a-note"> · test</small>}</td>
                  <td data-label="Amount">{dollars(g.amount_cents)}</td>
                  <td data-label="Note">{g.note ? <i>&ldquo;{g.note}&rdquo;</i> : <span className="a-note">None</span>}</td>
                  <td data-label="Status"><span className={`a-pill ${g.status === "paid" ? "attending" : g.status === "failed" ? "declined" : ""}`}>{STATUS[g.status]}</span></td>
                  <td data-label="Date">{when(g.paid_at ?? g.created_at)}</td>
                  <td data-label="Thanked">{g.status === "paid" ? <ThankedBox id={g.id} thanked={g.thanked} /> : ""}</td>
                </tr>
              ))}
              {!gifts.length && <tr><td colSpan={6} className="a-note">No card gifts yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
