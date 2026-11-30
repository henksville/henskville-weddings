"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

export function Envelope({ names, monogram, when, where, video: src }: { names: string; monogram: string; when: string; where: string; video: string }) {
  const [open, setOpen] = useState(false);
  const [video, setVideo] = useState(false);
  const vid = useRef<HTMLVideoElement>(null);
  const router = useRouter();
  const play = () => { setVideo(true); setTimeout(() => { vid.current?.play().catch(() => {}); }, 50); };
  const close = () => { vid.current?.pause(); setVideo(false); };

  return (
    <div className="env-wrap">
      <div className={`env-stage${open ? " open" : ""}`}>
        <div className={`envelope${open ? " open" : ""}`}>
          <div className="env-back" />
          <div className="env-card">
            <p className="eyebrow">You are invited</p>
            <div className="env-names">{names}</div>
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
