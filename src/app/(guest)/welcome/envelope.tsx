"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Direction } from "@/lib/directions";
import { Crest } from "../crest";
import { Royal } from "./royal";

export function Envelope({ names, monogram, when, where, video: src, opening = "envelope" }: { names: string; monogram: string; when: string; where: string; video: string; opening?: Direction["opening"] }) {
  const [open, setOpen] = useState(false);
  const [video, setVideo] = useState(false);
  const vid = useRef<HTMLVideoElement>(null);
  const router = useRouter();
  const play = () => { setVideo(true); setTimeout(() => { vid.current?.play().catch(() => {}); }, 50); };
  const close = () => { vid.current?.pause(); setVideo(false); };
  // Long names (e.g. "Amarachi & Henry") shrink just enough to stay on one line, so the date and place
  // still fit on the card. Re-checked once the script font has loaded, because it changes the width.
  const namesRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fit = () => {
      const el = namesRef.current;
      if (!el) return;
      el.style.fontSize = "";
      let size = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth && size > 18) { size -= 1; el.style.fontSize = `${size}px`; }
    };
    fit();
    document.fonts?.ready.then(fit).catch(() => {});
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [names]);

  if (opening === "ribbon" || opening === "drapes" || opening === "doors") {
    return (
      <Royal opening={opening} names={names} monogram={monogram} when={when} where={where} namesRef={namesRef} onWatch={src ? play : undefined} onEnter={() => router.push("/home")}>
        {video && (
          <div className="vid" role="dialog" aria-label="Save the date video">
            <button className="vid-close" onClick={close} aria-label="Close video">&times;</button>
            <video ref={vid} src={src} controls playsInline />
          </div>
        )}
      </Royal>
    );
  }

  if (opening === "stamp") {
    return (
      <div className="cs-wrap">
        <div className="cs-stage">
          <div className="cs-card">
            <div className="cs-crest"><Crest monogram={monogram} size={84} /></div>
            <div className="cs-text">
              <p className="eyebrow">Request the pleasure</p>
              <div className="env-names" ref={namesRef}>{names}</div>
              <div className="rule"><i /></div>
              <p>{when}</p><p className="g-small" style={{ margin: 0 }}>{where}</p>
            </div>
          </div>
          <div className="cs-actions">
            {src && <button className="g-btn ghost light" onClick={play}>Watch our save the date</button>}
            <button className="g-btn" onClick={() => router.push("/home")}>Enter the website</button>
          </div>
        </div>
        {video && (
          <div className="vid" role="dialog" aria-label="Save the date video">
            <button className="vid-close" onClick={close} aria-label="Close video">&times;</button>
            <video ref={vid} src={src} controls playsInline />
          </div>
        )}
      </div>
    );
  }

  if (opening === "wave") {
    return (
      <div className="wv-wrap">
        <div className="wv-stage">
          <div className="wv-card">
            <div className="hb-card">
              <p className="eyebrow">You are invited</p>
              <div className="env-names" ref={namesRef}>{names}</div>
              <div className="rule"><i /></div>
              <p>{when}</p><p className="g-small" style={{ margin: 0 }}>{where}</p>
            </div>
          </div>
          <div className="wv-actions">
            {src && <button className="g-btn ghost" onClick={play}>Watch our save the date</button>}
            <button className="g-btn" onClick={() => router.push("/home")}>Enter the website</button>
          </div>
        </div>
        {/* Two layers of sea that wash up over the screen and draw back, leaving the invitation behind. */}
        {["back", "front"].map((layer) => (
          <div key={layer} className={`wv-sea ${layer}`} aria-hidden>
            <svg viewBox="0 0 400 40" preserveAspectRatio="none"><path d="M0 22 q25 -26 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 V41 H0Z" /></svg>
          </div>
        ))}
        {video && (
          <div className="vid" role="dialog" aria-label="Save the date video">
            <button className="vid-close" onClick={close} aria-label="Close video">&times;</button>
            <video ref={vid} src={src} controls playsInline />
          </div>
        )}
      </div>
    );
  }

  if (opening === "rise") {
    // Petal positions are fixed (not random) so the page renders the same on the server and the phone.
    const petals = Array.from({ length: 14 }, (_, i) => ({ x: `${(i * 37) % 100}%`, s: `${8 + (i * 5) % 9}px`, t: `${7 + (i * 3) % 5}s`, d: `${-((i * 11) % 9)}s` }));
    return (
      <div className="rs-wrap">
        {petals.map((p, i) => <span key={i} className="rs-petal" aria-hidden style={{ "--x": p.x, "--s": p.s, "--t": p.t, "--d": p.d } as React.CSSProperties} />)}
        <div className="rs-stage">
          <div className="rs-card">
            <div className="hb-card">
              <p className="eyebrow">You are invited</p>
              <div className="env-names" ref={namesRef}>{names}</div>
              <div className="rule"><i /></div>
              <p>{when}</p><p className="g-small" style={{ margin: 0 }}>{where}</p>
            </div>
          </div>
          <div className="rs-actions">
            {src && <button className="g-btn ghost light" onClick={play}>Watch our save the date</button>}
            <button className="g-btn" onClick={() => router.push("/home")}>Enter the website</button>
          </div>
        </div>
        {video && (
          <div className="vid" role="dialog" aria-label="Save the date video">
            <button className="vid-close" onClick={close} aria-label="Close video">&times;</button>
            <video ref={vid} src={src} controls playsInline />
          </div>
        )}
      </div>
    );
  }

  if (opening === "split" || opening === "curtain") {
    return (
      <div className={`gs-wrap${opening === "curtain" ? " gn" : ""}${open ? " open" : ""}`}>
        <div className="gs-stage">
          <div className="gs-frame">
            <div className="hb-card">
              <p className="eyebrow">You are invited</p>
              <div className="env-names" ref={namesRef}>{names}</div>
              <div className="rule"><i /></div>
              <p>{when}</p><p className="g-small" style={{ margin: 0 }}>{where}</p>
            </div>
            <div className="gs-door l" /><div className="gs-door r" />
            <button className="gs-seal" aria-label="Open your invitation" onClick={() => setOpen(true)} tabIndex={open ? -1 : 0}>{opening === "curtain" ? "Open" : monogram}</button>
          </div>
          <p className="gs-hint">{open ? "" : "Tap the seal to open"}</p>
          <div className={`hb-actions${open ? " shown" : ""}`}>
            {src && <button className="g-btn ghost light" onClick={play}>Watch our save the date</button>}
            <button className="g-btn" onClick={() => router.push("/home")}>Enter the website</button>
          </div>
        </div>
        {video && (
          <div className="vid" role="dialog" aria-label="Save the date video">
            <button className="vid-close" onClick={close} aria-label="Close video">&times;</button>
            <video ref={vid} src={src} controls playsInline />
          </div>
        )}
      </div>
    );
  }

  if (opening === "band" || opening === "arch") {
    return (
      <div className={`hb-wrap${opening === "arch" ? " ba" : ""}${open ? " open" : ""}`}>
        <div className="hb-stage">
          <div className="hb-frame">
            <div className="hb-card">
              <p className="eyebrow">You are invited</p>
              <div className="env-names" ref={namesRef}>{names}</div>
              <div className="rule"><i /></div>
              <p>{when}</p><p className="g-small" style={{ margin: 0 }}>{where}</p>
            </div>
            <button className="hb-cover" aria-label="Open your invitation" onClick={() => setOpen(true)} tabIndex={open ? -1 : 0}><span>Tap to open</span></button>
          </div>
          <div className="hb-actions">
            {src && <button className="g-btn ghost light" onClick={play}>Watch our save the date</button>}
            <button className="g-btn" onClick={() => router.push("/home")}>Enter the website</button>
          </div>
        </div>
        {video && (
          <div className="vid" role="dialog" aria-label="Save the date video">
            <button className="vid-close" onClick={close} aria-label="Close video">&times;</button>
            <video ref={vid} src={src} controls playsInline />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="env-wrap">
      <div className={`env-stage${open ? " open" : ""}`}>
        <div className={`envelope${open ? " open" : ""}`}>
          <div className="env-back" />
          <div className="env-card">
            <p className="eyebrow">You are invited</p>
            <div className="env-names" ref={namesRef}>{names}</div>
            <div className="rule"><i /></div>
            <p>{when}</p><p className="g-small" style={{ margin: 0 }}>{where}</p>
          </div>
          <div className="env-flap" />
          <div className="env-front" />
          {!open && <button className="seal" aria-label="Break the seal and open your invitation" onClick={() => setOpen(true)}><span>{monogram.split("&").map((x, i) => <span key={i}>{i > 0 && <i>&amp;</i>}{x.trim()}</span>)}</span></button>}
        </div>
        <p className="env-hint">{open ? "" : "Tap the seal to open"}</p>
        <div className="env-actions">
          {src && <button className="g-btn ghost light" onClick={play}>Watch our save the date</button>}
          <button className="g-btn" onClick={() => router.push("/home")}>Enter the website</button>
        </div>
      </div>
      {video && (
        <div className="vid" role="dialog" aria-label="Save the date video">
          <button className="vid-close" onClick={close} aria-label="Close video">&times;</button>
          <video ref={vid} src={src} controls playsInline />
        </div>
      )}
    </div>
  );
}
