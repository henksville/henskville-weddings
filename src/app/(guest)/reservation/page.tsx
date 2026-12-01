import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentParty, firstNames } from "@/lib/guests";
import { getSettings } from "@/lib/settings";
import { choiceLines } from "@/lib/menu";
import { TZ } from "@/lib/tz";
import { mealWindow } from "@/lib/meal-change";
import { hasFeature } from "@/lib/plans";
import { EntryPass } from "../entry-pass";

export const metadata = { title: "Your reservation" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function ReservationPage({ searchParams }: { searchParams: SP }) {
  return (
    <main className="g-page">
      <Suspense fallback={<div className="g-card"><p className="g-small">Loading…</p></div>}>
        <Reservation searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Reservation({ searchParams }: { searchParams: SP }) {
  await connection();
  const changed = (await searchParams).changed === "1";
  const party = await currentParty();
  if (!party) redirect("/");
  if (party.status === "pending") redirect("/rsvp");
  if (party.status === "declined") redirect("/with-love");
  const s = await getSettings();
  const menuOn = s.menu.enabled;
  const w = mealWindow(s);
  const fmt = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: TZ });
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
      {changed && <p className="g-due" role="status">Your new meal choices are saved.</p>}
      {menuOn && w.until && !party.meal_changed_at && w.open && (
        <div className="g-sum"><p style={{ margin: 0 }}>You can change your meal choices <b>once</b>, until <b>{w.untilText}</b>.</p>
          <p style={{ margin: ".8rem 0 0" }}><Link className="g-btn ghost" href="/reservation/meals">Change our meals</Link></p></div>
      )}
      <p className="g-small">
        {menuOn && party.meal_changed_at ? `You changed your meals on ${fmt(party.meal_changed_at)}. Choices are now final. `
          : menuOn && w.until && !w.open ? `Meal choices closed on ${w.untilText}. `
          : menuOn && !w.until ? "Choices are locked. " : ""}
        If something changes, please contact {s.couple.contact} directly and they can reopen your reply.</p>
      {hasFeature("checkin") && !party.preview && <EntryPass partyId={party.id} label={party.label} />}
      <div className="rule"><i /></div>
      <div className="g-row"><Link className="g-btn ghost" href="/welcome">See the invitation again</Link><Link className="g-btn" href="/home">Go to the wedding website</Link></div>
    </div>
  );
}
