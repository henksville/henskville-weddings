import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentParty, firstNames } from "@/lib/guests";
import { getContent } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { hasFeature } from "@/lib/plans";
import { Banner } from "../blocks";
import { GiftForm } from "./gift-form";
import { stripe, stripeReady } from "@/lib/stripe";
import { applySession } from "@/lib/gifts";

export const metadata = { title: "With love" };

export default function WithLovePage({ searchParams }: PageProps<"/with-love">) {
  return (
    <Suspense fallback={<Banner img="" eyebrow="Wedding registry" title="With Love" />}>
      <WithLove searchParams={searchParams} />
    </Suspense>
  );
}

async function WithLove({ searchParams }: { searchParams: PageProps<"/with-love">["searchParams"] }) {
  await connection();
  const party = await currentParty();
  if (!party) redirect("/");
  if (party.status === "pending") redirect("/rsvp");
  const [sp, content, settings] = await Promise.all([searchParams, getContent(), getSettings()]);
  const gifts = hasFeature("gifts");
  const g = content.gifts;
  const declined = party.status === "declined";
  let thanked = false;
  if (gifts && sp.gift === "thanks" && typeof sp.session_id === "string" && /^cs_[A-Za-z0-9_]+$/.test(sp.session_id)) {
    // The webhook normally records the gift; this confirms it straight away when the key may read sessions.
    try {
      const s = await stripe<{ id: string; payment_status?: string; amount_total?: number; customer_details?: { email?: string }; client_reference_id?: string }>("GET", `checkout/sessions/${sp.session_id}`);
      if (s.client_reference_id === party.id) { await applySession("checkout.session.completed", s); thanked = true; }
    } catch { thanked = true; }
  }
  const pays = ([["Zelle", g.zelle], ["Venmo", g.venmo], ["Cash App", g.cashapp]] as const).filter(([, p]) => p.handle || p.qr);
  return (
    <>
      <Banner img={settings.theme.images.love} eyebrow="Wedding registry" title="With Love" />
      <section className="g-section g-narrow center">
        {declined && sp.thanks === "1" && <p className="g-ok">Thank you, {firstNames(party.members)}. Your reply has been sent. You will be missed.</p>}
        {(thanked || sp.gift === "thanks") && <p className="g-ok">Thank you so much for your gift. A receipt is on its way to your email.</p>}
        {sp.gift === "cancelled" && <p className="g-small">No payment was taken. You can try again whenever you like.</p>}
        <p>{g.message}</p>
        {g.amazon && (
          <div className="g-box">
            <h3>Our Amazon registry</h3>
            <p>Gifts ship straight to us.</p>
            <a className="g-btn" href={g.amazon} target="_blank" rel="noopener noreferrer">View our registry on Amazon</a>
          </div>
        )}
        {pays.length > 0 && (
          <div className="g-box">
            <h3>Send a gift</h3>
            <div className="g-qrs">
              {pays.map(([name, p]) => (
                <div className="g-qr" key={name}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.qr ? <img src={p.qr} alt={`${name} QR code`} /> : <div className="g-noqr">QR to come</div>}
                  <b>{name}</b><span>{p.handle}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {gifts && <div className="g-box"><h3>Send a gift by card or bank</h3>
          {stripeReady() ? <GiftForm couple={settings.couple.names} /> : <p className="g-small">Coming soon to this page.</p>}
        </div>}
        {!declined && <Link className="g-link" href="/reservation">Your reservation</Link>}
      </section>
    </>
  );
}
