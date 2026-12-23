"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Direction } from "@/lib/directions";
import { Look } from "./look";
import { Royal } from "./royal";

export function Envelope({ names, monogram, when, where, video: src, opening = "envelope" }: { names: string; monogram: string; when: string; where: string; video: string; opening?: Direction["opening"] }) {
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

  const shared = { names, monogram, when, where, namesRef, onWatch: src ? play : undefined, onEnter: () => router.push("/home") };
  const player = video && (
    <div className="vid" role="dialog" aria-label="Save the date video">
      <button className="vid-close" onClick={close} aria-label="Close video">&times;</button>
      <video ref={vid} src={src} controls playsInline />
    </div>
  );
  return opening === "ribbon" || opening === "drapes" || opening === "doors"
    ? <Royal opening={opening} {...shared}>{player}</Royal>
    : <Look opening={opening} {...shared}>{player}</Look>;
}
