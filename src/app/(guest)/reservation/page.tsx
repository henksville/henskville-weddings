import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentParty, firstNames } from "@/lib/guests";
import { getSettings } from "@/lib/settings";
import { choiceLines } from "@/lib/menu";
import { TZ } from "@/lib/tz";

export const metadata = { title: "Your reservation" };

export default function ReservationPage() {
  return (
    <main className="g-page">
      <Suspense fallback={<div className="g-card"><p className="g-small">Loading…</p></div>}>
        <Reservation />
      </Suspense>
    </main>
  );
}

async function Reservation() {
  await connection();
  const party = await currentParty();
  if (!party) redirect("/");
  if (party.status === "pending") redirect("/rsvp");
  if (party.status === "declined") redirect("/with-love");
  const s = await getSettings();
  const menuOn = s.menu.enabled;
  const date = party.rsvp_at ? new Date(party.rsvp_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: TZ }) : "";
  return (
    <div className="g-card">
      <p className="eyebrow">Confirmed</p>
      <h1>Thank you, {firstNames(party.members)}</h1>
      <p>Your reservation is confirmed{date ? ` (${date})` : ""}.{menuOn ? " Here is your menu." : ""}</p>
      {party.members.map((m) => (
        <div className="g-sum" key={m.id}>
          <h3>{firstNames([m])} {m.last_name}</h3>
          {menuOn && m.menu && <p>{choiceLines(s.menu, m.menu).map(([label, v]) => <span key={label}>{label}: {v}<br /></span>)}</p>}
        </div>
      ))}
      <p className="g-small">{menuOn ? "Choices are locked. " : ""}If something changes, please contact {s.couple.contact} directly and they can reopen your reply.</p>
      <div className="rule"><i /></div>
      <div className="g-row"><Link className="g-btn ghost" href="/welcome">See the invitation again</Link><Link className="g-btn" href="/home">Go to the wedding website</Link></div>
    </div>
  );
}
