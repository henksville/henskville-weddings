import { Suspense } from "react";
import { attendingGuest } from "@/lib/guest-page";
import type { PartyMember } from "@/lib/content-defaults";
import { pageLabel, photoBg } from "@/lib/settings-core";

export const metadata = { title: "The Inner Circle" };

const Hero = ({ img = "", title = "The Inner Circle" }: { img?: string; title?: string }) => (
  <div className="g-portrait">
    <div className="g-portrait-in"><p className="eyebrow">Bridal party</p><h1>{title}</h1></div>
    <div className="g-portrait-img" style={{ backgroundImage: photoBg(img) }} />
  </div>
);

export default function CirclePage() {
  return <Suspense fallback={<Hero />}><Body /></Suspense>;
}

function Grid({ people, letter }: { people: PartyMember[]; letter: string }) {
  return (
    <div className="g-party">
      {people.map((m, i) => (
        <div className="g-member" key={m.id}>
          <div className="g-pic">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {m.photo ? <img src={m.photo} alt={m.name} loading="lazy" /> : <span>{letter}{i + 1}</span>}
          </div>
          <h4>{m.name || "Name to come"}</h4>
          <span>{m.role}</span>
        </div>
      ))}
    </div>
  );
}

async function Body() {
  const { content: { party }, settings: s } = await attendingGuest();
  return (
    <>
      <Hero img={s.theme.images.circle} title={pageLabel(s, "/inner-circle")} />
      <section className="g-section g-wide">
        <h2 className="center">{party.headings[0]}</h2>
        <Grid people={party.bridesmaids} letter="B" />
        {party.groomsmen.length > 0 && <h2 className="center" style={{ marginTop: "3.5rem" }}>{party.headings[1]}</h2>}
        <Grid people={party.groomsmen} letter="G" />
      </section>
    </>
  );
}
