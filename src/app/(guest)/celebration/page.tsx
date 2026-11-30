import { Suspense } from "react";
import { attendingGuest } from "@/lib/guest-page";
import { roman } from "@/lib/content-defaults";
import { tzLabel } from "@/lib/tz";
import { Banner, MapLink, Paras } from "../blocks";
import { Gallery } from "../ui";

export const metadata = { title: "The Celebration" };

export default function CelebrationPage() {
  return <Suspense fallback={<Banner img="" eyebrow="" title="The Celebration" />}><Body /></Suspense>;
}

async function Body() {
  const { content, settings: s, chapters } = await attendingGuest();
  return (
    <>
      <Banner img={s.theme.images.celebration} eyebrow={`${s.when} · ${s.where}`} title="The Celebration" />
      <section className="g-band">
        <div className="g-events">
          {chapters.map((c, i) => (
            <div key={c.n} className={`g-event${i % 2 === 0 && chapters.length > 1 ? " trad" : ""}`}>
              <p className="eyebrow">Chapter {roman(c.n)}</p>
              <h3>{c.title}</h3>
              <p>{c.date}</p>
              <dl>
                {c.events.map((v) => (
                  <div key={v.id}><dt>{v.title} &middot; {v.time}</dt>
                    <dd>{v.name}<br />{v.address}<br /><MapLink name={v.name} address={v.address} /></dd></div>
                ))}
                {c.dress && <div><dt>Attire</dt><dd>{c.dress}</dd></div>}
              </dl>
            </div>
          ))}
        </div>
      </section>
      <section className="g-section g-narrow">
        {s.adultsOnly && <p className="g-adults center"><b>Adults only.</b> We love your little ones, but our celebration is for adults. We kindly ask that no children attend any of the events.</p>}
        <p className="eyebrow center">Order of {chapters.length > 1 ? "the weekend" : "the day"}</p>
        <div className="g-timeline">
          {content.venues.map((v) => (
            <div key={v.id}><span>{v.date.replace(/, \d{4}$/, "")} &middot; {v.time}</span><h3>{v.title}</h3><p>{v.name}</p></div>
          ))}
        </div>
        <p className="g-small center">Times are {tzLabel()} Time.</p>
      </section>
      {content.traditions.text.length > 0 && (
        <section className="g-section g-dark">
          <div className="g-narrow center">
            <p className="eyebrow">A tribute to tradition</p>
            <h2>{content.traditions.title}</h2>
            <div className="rule"><i /></div>
            <Paras items={content.traditions.text} />
          </div>
        </section>
      )}
      {content.galleries.celebration.length > 0 && <section className="g-section g-wide"><Gallery images={content.galleries.celebration} alt={s.couple.names} /></section>}
    </>
  );
}
