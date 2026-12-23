"use client";
import { useState } from "react";
import { preload } from "react-dom";

// The openings of the eight illustrated designs. Each has a closed cover made from its own artwork (public/looks/<id>)
// with the couple's initials on a seal or medallion. A tap anywhere on the cover opens it onto the illustrated scene,
// which holds the invitation. Like the Royal openings, the colours belong to the artwork (looks.css), so the words are
// always readable on it, whatever colours the couple chose for the rest of the site.

export type LookOpening = "envelope" | "wave" | "split" | "rise" | "arch" | "curtain" | "band" | "stamp";

/** Which artwork each opening uses, and the images its cover needs. */
const ART: Record<LookOpening, { id: string; files: string[] }> = {
  envelope: { id: "classic", files: ["front", "flap"] },
  wave: { id: "coastal", files: ["cover"] },
  split: { id: "garden", files: ["cover", "frame"] },
  rise: { id: "romantic", files: ["cover"] },
  arch: { id: "boho", files: ["cover", "frame"] },
  curtain: { id: "noir", files: ["cover"] },
  band: { id: "heritage", files: ["cover"] },
  stamp: { id: "crest", files: ["cover"] },
};

/** The moving parts of each cover. looks.css paints and moves them. */
const PARTS: Record<LookOpening, string[]> = {
  envelope: ["front", "flap"],
  wave: ["foam", "tide"],
  split: ["leaf l", "leaf r", "wall"],
  rise: ["half l", "half r"],
  arch: ["leaf l", "leaf r", "wall"],
  curtain: ["half l", "half r"],
  band: ["cloth"],
  stamp: ["book", "press"],
};

// Petal positions are fixed (not random) so the page renders the same on the server and the phone.
const PETALS = [[8, 9, 0], [22, 11, 3], [37, 10, 6], [55, 12, 1.5], [68, 9.5, 4.5], [81, 11.5, 7], [92, 10.5, 2.5]];

export function Look({ opening, names, monogram, when, where, namesRef, onWatch, onEnter, children }: {
  opening: LookOpening; names: string; monogram: string; when: string; where: string;
  namesRef: React.RefObject<HTMLDivElement | null>; onWatch?: () => void; onEnter: () => void; children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const art = ART[opening];
  // Fetch the cover first, so the scene behind it isn't seen before the guest opens it.
  for (const f of art.files) preload(`/looks/${art.id}/${f}.webp`, { as: "image", fetchPriority: "high" });

  // "Kim & Lee" is set on three lines; any other form of the names stays as it was written.
  const pair = names.split(/\s*&\s*|\s+and\s+/i);
  const initials = monogram.replace(/\s+/g, "");

  return (
    <div className={`lk-wrap is-${opening}${open ? " open" : ""}`}>
      <div className="lk-stage">
        <div className="lk-frame">
          <div className="lk-scene" />
          {opening === "rise" && <div className="lk-petals" aria-hidden>{PETALS.map(([x, t, d]) => <i key={x} style={{ "--x": `${x}%`, "--t": `${t}s`, "--d": `${d}s` } as React.CSSProperties} />)}</div>}

          <div className="lk-card">
            <p className="lk-small">You are cordially invited</p>
            <div className="lk-names" ref={namesRef} role="heading" aria-level={1} aria-label={names}>
              {pair.length === 2 ? <><span>{pair[0]}</span><span className="amp">&amp;</span><span>{pair[1]}</span></> : <span className="whole">{names}</span>}
            </div>
            <div className="lk-rule" aria-hidden><i /></div>
            <p className="lk-when">{when}</p>
            <p className="lk-where">{where}</p>
            <button className="lk-enter" onClick={onEnter}>Enter the website</button>
          </div>

          <div className="lk-glow" aria-hidden />
          <button className="lk-cover" aria-label="Open your invitation" onClick={() => setOpen(true)} tabIndex={open ? -1 : 0}>
            <span className="lk-parts">{PARTS[opening].map((p) => <span key={p} className={`lk-part ${p}`} />)}</span>
            <span className="lk-mono" style={{ "--fit": Math.min(1, 3.2 / Math.max(1, initials.length)) } as React.CSSProperties}>{initials}</span>
            <span className="lk-tap">Tap to open</span>
          </button>
        </div>
        {onWatch && <div className="lk-actions"><button className="g-btn ghost light" onClick={onWatch}>Watch our save the date</button></div>}
      </div>
      {children}
    </div>
  );
}
