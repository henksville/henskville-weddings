import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentParty } from "@/lib/guests";
import { getContent } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { GateForm } from "./(guest)/gate-form";
import { Crest } from "./(guest)/crest";
import { hasCrest } from "@/lib/directions";
import "./(guest)/guest.css";
import "./(guest)/directions.css";

export default function Home() {
  return (
    <Suspense fallback={<main className="g-hero" />}>
      <Gate />
    </Suspense>
  );
}

async function Gate() {
  await connection();
  const party = await currentParty();
  if (party) redirect(party.status === "pending" ? "/rsvp" : party.status === "attending" ? "/welcome" : "/with-love");
  const [s, content] = await Promise.all([getSettings(), getContent()]);
  const bg = s.theme.images.gate;
  return (
    <main className={`g-hero${bg ? " g-hero-bg" : ""}`} style={bg ? { backgroundImage: `url(${bg})` } : undefined}>
      <div className="g-hero-in">
        {hasCrest(s.theme.direction) ? <Crest monogram={s.couple.monogram} size={64} /> : <div className="g-mono">{s.couple.monogram}</div>}
        <p className="eyebrow" style={{ marginTop: "1.2rem" }}>The wedding celebration of</p>
        <h1>{s.couple.names}</h1>
        <p className="g-tag">{content.home.tagline.split("\n").map((l, i) => <span key={i}>{l}<br /></span>)}</p>
        <div className="rule"><i /></div>
        <div className="g-date">{s.when} &middot; {s.where}</div>
        <GateForm />
      </div>
    </main>
  );
}
