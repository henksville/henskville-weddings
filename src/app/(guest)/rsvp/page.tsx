import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentParty, firstNames } from "@/lib/guests";
import { parseAddress } from "@/lib/address";
import { fmtDue, pastDue } from "@/lib/deadline";
import { getSettings } from "@/lib/settings";
import { hasFeature } from "@/lib/plans";
import { mealWindow } from "@/lib/meal-change";
import { RsvpFlow } from "./rsvp-flow";

export const metadata = { title: "Kindly reply" };

export default function RsvpPage() {
  return (
    <main className="g-page">
      <Suspense fallback={<div className="g-card"><p className="g-small">Loading your invitation…</p></div>}>
        <Rsvp />
      </Suspense>
    </main>
  );
}

async function Rsvp() {
  await connection();
  const party = await currentParty();
  if (!party) redirect("/");
  if (party.status === "attending") redirect("/welcome");
  if (party.status === "declined") redirect("/with-love");
  const s = await getSettings();
  if (pastDue(party.rsvp_due)) {
    return (
      <div className="g-card">
        <p className="eyebrow">Kindly reply</p>
        <h1>Our reply date has passed</h1>
        <p>We asked for replies by {fmtDue(party.rsvp_due)}, and we did not receive one from you in time.</p>
        <p>If you would still like to reply, please contact {s.couple.contact} directly, or email <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>, and we will do our best to help.</p>
      </div>
    );
  }
  const people = party.members.map((m) => ({ name: `${m.first_name} ${m.last_name}`.trim(), first: firstNames([m]) }));
  return <RsvpFlow people={people} phone={party.phone ?? ""} email={party.email ?? ""} address={parseAddress(party.address)} hasAddress={!!party.address?.trim()} due={fmtDue(party.rsvp_due)}
    opts={{ couple: s.couple.names, contact: s.couple.contact, adultsOnly: s.adultsOnly, menu: s.menu, cards: hasFeature("cards"), sms: hasFeature("sms"), smsOk: party.sms_ok,
      mealChangeUntil: (() => { const w = mealWindow(s); return w.open ? w.untilText : ""; })() }} />;
}
