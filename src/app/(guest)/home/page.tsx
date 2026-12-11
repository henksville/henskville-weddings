import { Suspense } from "react";
import Link from "next/link";
import { attendingGuest } from "@/lib/guest-page";
import { firstNames } from "@/lib/guests";
import { roman } from "@/lib/content-defaults";
import { photoBg } from "@/lib/settings-core";
import { Countdown } from "../ui";
import { Crest } from "../crest";
import { hasCrest } from "@/lib/directions";

export const metadata = { title: "Welcome" };

export default function HomePage() {
  return <Suspense fallback={<div className="g-hero-photo" />}><Body /></Suspense>;
}

async function Body() {
  const { party, content, settings: s, chapters } = await attendingGuest();
  const text = (
    <>
      {hasCrest(s.theme.direction) && <Crest monogram={s.couple.monogram} size={52} />}
      <p className="eyebrow">Welcome, {firstNames(party.members)}</p>
      <h1>{s.couple.names}</h1>
      <p className="g-tag">{content.home.tagline.split("\n").map((l, i) => <span key={i}>{l}<br /></span>)}</p>
      <div className="rule"><i /></div>
      <div className="g-date">{s.when} &middot; {s.where}</div>
      <Countdown to={s.firstEvent} />
      <Link className="g-btn" href="/our-story">Enter our love story</Link>
    </>
  );
  return (
    <>
      {s.theme.homeLayout === "full-bleed" ? (
        // Same look as the password page's full-bleed photo (g-hero/g-hero-bg in guest.css).
        <section className="g-hero g-hero-bg" style={{ backgroundImage: photoBg(s.theme.images.home) }}>
          <div className="g-hero-in">{text}</div>
        </section>
      ) : (
        <section className="g-hero-photo">
          <div className="g-hero-pic" style={{ backgroundImage: photoBg(s.theme.images.home) }} />
          <div className="g-hero-text">{text}</div>
        </section>
      )}
      {chapters.length > 0 && (
        <section className="g-section center">
          <p className="eyebrow">{chapters.length > 1 ? `One love. ${chapters.length === 2 ? "Two" : chapters.length === 3 ? "Three" : chapters.length} celebrations.` : "Join us"}</p>
          <h2>{chapters.length > 1 ? "A Wedding Weekend" : "Our Wedding Day"}</h2>
          <div className="g-chapters">
            {chapters.map((c) => (
              <Link key={c.n} href="/celebration" className="g-chapter" style={{ backgroundImage: photoBg(c.image) }}>
                <span>Chapter {roman(c.n)}</span><b>{c.title}</b><small>{c.date.replace(/, \d{4}$/, "")}</small>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
