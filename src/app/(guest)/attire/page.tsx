import { Suspense } from "react";
import { attendingGuest } from "@/lib/guest-page";
import { roman, type Palette } from "@/lib/content-defaults";
import { Banner } from "../blocks";

export const metadata = { title: "Dressed for the Occasion" };

export default function AttirePage() {
  return <Suspense fallback={<Banner img="" eyebrow="Guest attire and colors" title="Dressed for the Occasion" />}><Body /></Suspense>;
}

const Swatches = ({ g }: { g: Palette }) => (
  <>
    <p className="eyebrow" style={{ marginTop: "1.6rem" }}>{g.title}</p>
    <div className="g-swatches">
      {g.colors.map(([n, h]) => <div className="g-sw" key={n + h}><i style={{ background: h }} />{n}<small>{h.toUpperCase()}</small></div>)}
    </div>
  </>
);

async function Body() {
  const { settings: s, chapters } = await attendingGuest();
  return (
    <>
      <Banner img={s.theme.images.attire} eyebrow="Guest attire and colors" title="Dressed for the Occasion" />
      <section className="g-section g-narrow center">
        {chapters.map((c, i) => (
          <div key={c.n}>
            {i > 0 && <div className="rule"><i /></div>}
            <p className="eyebrow">Chapter {roman(c.n)} &middot; {c.title.replace(/^The /, "")} &middot; {c.date}</p>
            <h2>Dress code</h2>
            <p>{c.dress || "Details to come"}</p>
            {c.groups.map((g) => <Swatches g={g} key={g.title} />)}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.board && <img className="g-board" src={c.board} alt={`${c.title} color board`} loading="lazy" />}
          </div>
        ))}
      </section>
    </>
  );
}
