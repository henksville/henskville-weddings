"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const PAGES = [
  ["/home", "Home"], ["/our-story", "The Beginning"], ["/celebration", "The Celebration"], ["/inner-circle", "The Inner Circle"],
  ["/attire", "Dressed for the Occasion"], ["/your-stay", "Your Stay"], ["/share", "Share Memories"], ["/with-love", "With Love"], ["/reservation", "Your Reservation"],
] as const;

export function GuestNav({ full, hide = [] }: { full: boolean; hide?: string[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const items = (full ? PAGES : PAGES.filter(([h]) => h === "/with-love")).filter(([h]) => !hide.includes(h));
  return (
    <nav className={`g-nav${open ? " open" : ""}`} aria-label="Wedding website">
      {items.length > 1 && <button className="g-burger" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>&#9776;</button>}
      <div className="g-nav-links">
        {items.map(([href, label]) => <Link key={href} href={href} className={path === href ? "on" : ""} onClick={() => setOpen(false)}>{label}</Link>)}
      </div>
    </nav>
  );
}

export function VideoButton({ src, label, className = "g-btn" }: { src: string; label: string; className?: string }) {
  const [on, setOn] = useState(false);
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (on) v.current?.play().catch(() => {}); }, [on]);
  return (
    <>
      <button className={className} onClick={() => setOn(true)}>{label}</button>
      {on && (
        <div className="vid" role="dialog" aria-label={label}>
          <button className="vid-close" aria-label="Close video" onClick={() => { v.current?.pause(); setOn(false); }}>&times;</button>
          <video ref={v} src={src} controls playsInline />
        </div>
      )}
    </>
  );
}

export function Gallery({ images, alt }: { images: string[]; alt: string }) {
  const [i, setI] = useState<number | null>(null);
  useEffect(() => {
    if (i === null) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") setI(null);
      if (e.key === "ArrowRight") setI((x) => (x! + 1) % images.length);
      if (e.key === "ArrowLeft") setI((x) => (x! - 1 + images.length) % images.length);
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [i, images.length]);
  return (
    <>
      <div className="g-gallery">
        {images.map((src, n) => (
          <button key={src} onClick={() => setI(n)} aria-label={`Open photo ${n + 1}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={alt} loading="lazy" />
          </button>
        ))}
      </div>
      {i !== null && (
        <div className="lb" role="dialog" aria-label="Photo viewer" onClick={(e) => { if (e.target === e.currentTarget) setI(null); }}>
          <button className="lb-x" aria-label="Close" onClick={() => setI(null)}>&times;</button>
          <button className="lb-p" aria-label="Previous photo" onClick={() => setI((i - 1 + images.length) % images.length)}>&#8249;</button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={images[i]} alt={alt} />
          <button className="lb-n" aria-label="Next photo" onClick={() => setI((i + 1) % images.length)}>&#8250;</button>
        </div>
      )}
    </>
  );
}

export function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0), t = setInterval(tick, 30000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  if (now === null) return <div className="g-count" />;
  const d = new Date(to).getTime() - now;
  if (d <= 0) return null;
  const parts: [number, string][] = [[Math.floor(d / 864e5), "Days"], [Math.floor(d / 36e5) % 24, "Hours"], [Math.floor(d / 6e4) % 60, "Minutes"]];
  return <div className="g-count">{parts.map(([v, l]) => <div key={l}><b>{v}</b><span>{l}</span></div>)}</div>;
}
