import { Suspense } from "react";
import { attendingGuest } from "@/lib/guest-page";
import { Banner, MapLink } from "../blocks";

export const metadata = { title: "Your Stay" };

export default function StayPage() {
  return <Suspense fallback={<Banner img="" eyebrow="Travel and accommodations" title="Your Stay" />}><Body /></Suspense>;
}

async function Body() {
  const { content, settings: s } = await attendingGuest();
  const t = content.travel;
  return (
    <>
      <Banner img={s.theme.images.stay} eyebrow="Travel and accommodations" title="Your Stay" />
      <section className="g-section g-narrow">
        <div className="g-box"><h3>Getting to {s.where}</h3>
          <p><b>Fly into:</b> {t.airport}{t.airportAddress && <><br />{t.airportAddress}<br /><MapLink name={t.airport} address={t.airportAddress} /></>}</p>
          {t.notes && <p>{t.notes}</p>}
        </div>
        <div className="g-box"><h3>Where to stay</h3>
          {content.hotels.length ? content.hotels.map((h) => (
            <div className="g-place" key={h.id}><b>{h.name}</b><br />{h.address}{h.note && <><br /><i>{h.note}</i></>}<br />
              <MapLink name={h.name} address={h.address} />{h.link && <> &middot; <a href={h.link} target="_blank" rel="noopener noreferrer">Book a room</a></>}</div>
          )) : <p className="g-small">Hotel suggestions are coming soon.</p>}
        </div>
        <div className="g-box"><h3>Venues</h3>
          {content.venues.map((v) => (
            <div className="g-place" key={v.id}><b>{v.title}</b> &middot; {v.date}, {v.time}<br />{v.name}, {v.address}<br /><MapLink name={v.name} address={v.address} /></div>
          ))}
        </div>
      </section>
      <section className="g-band">
        <div className="g-narrow">
          <p className="eyebrow center">While you are in town</p>
          <h2 className="center">Things to Do in {s.where}</h2>
          <div className="g-todo">
            {content.todo.length ? content.todo.map((x) => (
              <div className="g-box" key={x.id}>
                <h3>{x.title}</h3>
                {x.when && <p className="eyebrow" style={{ margin: ".2rem 0" }}>{x.when}</p>}
                {x.note && <p>{x.note}</p>}
                <p>{x.address}{x.address && <><br /><MapLink name={x.title} address={x.address} /></>}
                  {x.link && <> &middot; <a href={x.link} target="_blank" rel="noopener noreferrer">More info</a></>}</p>
              </div>
            )) : <p className="g-small center">Suggestions are coming soon.</p>}
          </div>
        </div>
      </section>
    </>
  );
}
