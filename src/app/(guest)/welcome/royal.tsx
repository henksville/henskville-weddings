"use client";
import { useEffect, useRef, useState } from "react";
import { tieRibbon } from "./ribbon";

// The three Royal openings. Each has its own cover (ribbon-tied envelope, curtains, double doors) and its own seal, and
// all three open in a burst of light onto the illustrated palace (public/royal), which holds the invitation.
// The covers keep the artwork's own jewel colour (royal.css), so they always match the palace behind them.

const PETALS = [[8, 9, 0], [22, 11, 3], [37, 10, 6], [55, 12, 1.5], [68, 9.5, 4.5], [81, 11.5, 7], [92, 10.5, 2.5]];

/** The couple's initials, shrunk when a monogram is longer than the usual "A&B". */
function Initials({ monogram, size = 25 }: { monogram: string; size?: number }) {
  const text = monogram.replace(/\s+/g, "");
  return <text x="60" y="68" textAnchor="middle" className="ry-initials" style={{ fontSize: Math.min(size, (size * 3.2) / Math.max(1, text.length)) }}>{text}</text>;
}

/** Burgundy: a scalloped gold seal on the knot of the ribbon. */
function ScallopSeal({ monogram }: { monogram: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden>
      {Array.from({ length: 12 }, (_, i) => <circle key={i} className="ry-gold" cx={(60 + 46 * Math.cos((i * Math.PI) / 6)).toFixed(1)} cy={(60 + 46 * Math.sin((i * Math.PI) / 6)).toFixed(1)} r="9" />)}
      <circle className="ry-rim" cx="60" cy="60" r="46" /><circle className="ry-face" cx="60" cy="60" r="39" /><circle className="ry-ring" cx="60" cy="60" r="34" />
      <Initials monogram={monogram} />
    </svg>
  );
}

/** Purple: an eight-pointed gold rosette. */
function RosetteSeal({ monogram }: { monogram: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden>
      <polygon className="ry-gold" points="114,60 96.96,75.31 98.18,98.18 75.31,96.96 60,114 44.69,96.96 21.82,98.18 23.04,75.31 6,60 23.04,44.69 21.82,21.82 44.69,23.04 60,6 75.31,23.04 98.18,21.82 96.96,44.69" />
      <circle className="ry-rim" cx="60" cy="60" r="38" /><circle className="ry-face" cx="60" cy="60" r="32" /><circle className="ry-ring" cx="60" cy="60" r="27" />
      <Initials monogram={monogram} size={21} />
    </svg>
  );
}

const LABEL = {
  ribbon: "Break the seal and open your invitation",
  drapes: "Part the curtains and open your invitation",
  doors: "Press the gold seal to open the doors",
};

export function Royal({ opening, names, monogram, when, where, namesRef, onWatch, onEnter, children }: {
  opening: "ribbon" | "drapes" | "doors"; names: string; monogram: string; when: string; where: string;
  namesRef: React.RefObject<HTMLDivElement | null>; onWatch?: () => void; onEnter: () => void; children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const ribbon = useRef<ReturnType<typeof tieRibbon> | null>(null);

  useEffect(() => {
    if (opening !== "ribbon" || !canvas.current || !left.current || !right.current) return;
    const tied = tieRibbon(canvas.current, [left.current, right.current]);
    ribbon.current = tied;
    return () => { tied.stop(); ribbon.current = null; };
  }, [opening]);

  const start = () => { ribbon.current?.snap(); setOpen(true); };
  // "Olivia & Henry" is set on three lines; any other form of the names stays as it was written.
  const pair = names.split(/\s*&\s*|\s+and\s+/i);
  const seal = { className: "ry-seal", "aria-label": LABEL[opening], onClick: start, tabIndex: open ? -1 : 0 };
  const hint = <p className="ry-hint">Tap the seal to open</p>;

  return (
    <div className={`ry-wrap is-${opening}${open ? " open" : ""}`}>
      <div className="ry-stage">
        <div className="ry-frame">
          <div className="ry-palace" />
          <div className="ry-glow" />
          <div className="ry-petals" aria-hidden>{PETALS.map(([x, t, d]) => <i key={x} style={{ "--x": `${x}%`, "--t": `${t}s`, "--d": `${d}s` } as React.CSSProperties} />)}</div>

          <div className="ry-card">
            <p className="ry-eyebrow">You are cordially invited</p>
            <div className="ry-names" ref={namesRef} role="heading" aria-level={1} aria-label={names}>
              {pair.length === 2 ? <><span>{pair[0]}</span><span className="amp">&amp;</span><span>{pair[1]}</span></> : <span className="whole">{names}</span>}
            </div>
            <div className="ry-rule" aria-hidden><i /></div>
            <p className="ry-when">{when}</p>
            <p className="ry-where">{where}</p>
            <button className="ry-enter" onClick={onEnter}>Enter the website</button>
          </div>

          {opening === "ribbon" && (
            <div className="ry-cover">
              <div className="ry-half l" /><div className="ry-half r" />
              <div className="ry-low">{hint}</div>
            </div>
          )}
          {opening === "drapes" && (
            <div className="ry-cover">
              <div className="ry-drape l" /><div className="ry-drape r" />
              <div className="ry-mid"><button {...seal}><RosetteSeal monogram={monogram} /></button>{hint}</div>
            </div>
          )}
          {opening === "doors" && (
            <div className="ry-cover">
              <div className="ry-doors">{["l", "r"].map((side) => <div key={side} className={`ry-door ${side}`}><b /><b /><i /><i /></div>)}</div>
              <div className="ry-mid"><button {...seal}><span className="ry-wax" /></button>{hint}</div>
            </div>
          )}

          <div className="ry-burst" aria-hidden><b /><span /><i /></div>

          {opening === "ribbon" && (
            <>
              <canvas ref={canvas} className="ry-ribbon" aria-hidden />
              <button {...seal} className="ry-seal knot"><ScallopSeal monogram={monogram} /></button>
              <div ref={left} className="ry-piece l" aria-hidden><ScallopSeal monogram={monogram} /></div>
              <div ref={right} className="ry-piece r" aria-hidden><ScallopSeal monogram={monogram} /></div>
            </>
          )}
        </div>
        {onWatch && <div className="ry-actions"><button className="g-btn ghost light" onClick={onWatch}>Watch our save the date</button></div>}
      </div>
      {children}
    </div>
  );
}
