// The printed invitation card: a 5 x 7 inch portrait card. The couple's colour portrait (Settings > theme
// "Printed card portrait") fills the left and fades softly into the card, with the invitation on the right,
// so it reads as one piece. Without a portrait the left side is a plain panel in the theme colour. Only dates and times are shown (no venues). One layout (in PDF points) is drawn two ways:
// as a vector PDF for the printer (one page per guest) and as a 300 dpi PNG image.
import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, setCharacterSpacing, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { Venue } from "./content-defaults";
import type { Settings } from "./settings-core";
import { readImage } from "./content";

export const CARD = { w: 360, h: 504, dpi: 300 }; // 5 x 7 in at 72 points per inch
const PHOTO = { focusX: 0.54, zoom: 1.1, coupleX: 100 };
const FADE = { from: 150, to: 236 }; // the portrait melts into the ivory between these x positions

type Color = "ivory" | "ink" | "soft" | "gold" | "olive" | "burgundy" | "panel";
type Palette = Record<Color, string>;
const paletteOf = (s: Settings): Palette => {
  const c = s.theme.colors;
  return { ivory: c.bg, ink: c.ink, soft: c.muted, gold: c.accent, olive: c.primary, burgundy: c.highlight, panel: c.surface };
};

const FONT_FILES = {
  display: "bodoni-moda-latin-400-normal.woff",
  serif: "cormorant-garamond-latin-500-normal.woff",
  italic: "cormorant-garamond-latin-400-italic.woff",
  script: "pinyon-script-latin-400-normal.woff",
} as const;
type FontKey = keyof typeof FONT_FILES;

type Metrics = { upm: number; ascent: number; descent: number; layout: (t: string) => { advanceWidth: number } };
type Assets = { fonts: Record<FontKey, Buffer>; metrics: Record<FontKey, Metrics> };
type Photo = { buf: Buffer; w: number; h: number; png: boolean };

let assets: Promise<Assets> | null = null;
function loadAssets(): Promise<Assets> {
  assets ??= (async () => {
    const dir = join(process.cwd(), "src/assets/fonts");
    const keys = Object.keys(FONT_FILES) as FontKey[];
    const bufs = await Promise.all(keys.map((k) => readFile(join(dir, FONT_FILES[k]))));
    const fonts = Object.fromEntries(keys.map((k, i) => [k, bufs[i]])) as Record<FontKey, Buffer>;
    const metrics = Object.fromEntries(keys.map((k, i) => {
      const f = fontkit.create(bufs[i]) as unknown as { unitsPerEm: number; ascent: number; descent: number; layout: Metrics["layout"] };
      return [k, { upm: f.unitsPerEm, ascent: f.ascent, descent: f.descent, layout: (t: string) => f.layout(t) }];
    })) as Record<FontKey, Metrics>;
    return { fonts, metrics };
  })().catch((e) => { assets = null; throw e; });
  return assets;
}

/** The portrait from the theme, with its pixel size read from the file header. */
/** The couple's uploaded photo, or a bundled demo photo (public/demo). */
async function photoBytes(src: string): Promise<Buffer | null> {
  const demo = /^\/demo\/(essential|signature)\/([\w-]+\.jpg)$/.exec(src);
  if (demo) return readFile(join(process.cwd(), "public", "demo", demo[1], demo[2])).catch(() => null);
  const m = /^\/files\/(content\/.+)$/.exec(src);
  const f = m ? await readImage(m[1]) : null;
  if (!f) return null;
  return Buffer.isBuffer(f.body) ? f.body : Buffer.from(await new Response(f.body as ReadableStream).arrayBuffer());
}

async function loadPhoto(src: string): Promise<Photo | null> {
  const buf = await photoBytes(src);
  if (!buf) return null;
  const png = buf.subarray(0, 4).toString("hex") === "89504e47";
  if (png) return { buf, png, w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  // JPEG: walk the markers to the frame header (SOF0-SOF15, except DHT/JPG/DAC).
  for (let i = 2; i < buf.length - 9;) {
    if (buf[i] !== 0xff) { i++; continue; }
    const mk = buf[i + 1];
    if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return { buf, png, h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

type Text = { t: "text"; text: string; font: FontKey; size: number; color: Color; y: number; ls: number };
type Box = { t: "box"; x: number; y: number; w: number; h: number; color: Color; line?: number };
type Diamond = { t: "diamond"; cx: number; cy: number; r: number; color: Color };
type Fade = { t: "fade"; x0: number; x1: number };
type El = Text | Box | Diamond | Fade;

/** general: the same card for anyone, with no name or password on it (printed in bulk and mailed to whoever asks). */
export type CardGuest = { names: string; ceremony: boolean; password?: string; general?: boolean };

const PANEL = { x: 184, w: CARD.w - 184, pad: 20 };
const CX = PANEL.x + PANEL.w / 2;
const MAX_W = PANEL.w - PANEL.pad * 2;

const width = (m: Metrics, text: string, size: number, ls: number) => (m.layout(text).advanceWidth / m.upm) * size + ls * text.length;

/** Builds every element of one card. Lines that would run past the frame are shrunk to fit. */
function layout(s: Settings, guest: CardGuest, venues: Venue[], metrics: Record<FontKey, Metrics>, photo: boolean): El[] {
  const els: El[] = [];
  const text = (s: string, font: FontKey, size: number, color: Color, y: number, ls = 0) => {
    const w = width(metrics[font], s, size, ls);
    const k = w > MAX_W ? MAX_W / w : 1;
    els.push({ t: "text", text: s, font, size: size * k, color, y, ls: ls * k });
  };
  const ornament = (y: number) => {
    els.push({ t: "box", x: CX - 40, y: y - 0.3, w: 32, h: 0.6, color: "gold" }, { t: "box", x: CX + 8, y: y - 0.3, w: 32, h: 0.6, color: "gold" });
    els.push({ t: "diamond", cx: CX, cy: y, r: 2.6, color: "burgundy" });
  };

  if (photo) els.push({ t: "fade", x0: FADE.from, x1: FADE.to });
  else els.push({ t: "box", x: 0, y: 0, w: FADE.to, h: CARD.h, color: "panel" });
  els.push({ t: "box", x: FADE.to - 0.5, y: 0, w: CARD.w - FADE.to + 0.5, h: CARD.h, color: "ivory" });
  els.push({ t: "box", x: 10, y: 10, w: CARD.w - 20, h: CARD.h - 20, color: "gold", line: 0.5 });

  text(s.couple.monogram.toUpperCase(), "display", 10, "gold", 52, 3.2);
  text("TOGETHER WITH", "serif", 6.6, "soft", 72, 1.8);
  text("THEIR FAMILIES", "serif", 6.6, "soft", 82, 1.8);
  text(s.couple.partner1 || s.couple.names, "script", 26, "burgundy", 116);
  if (s.couple.partner2) {
    text("&", "italic", 13, "gold", 136);
    text(s.couple.partner2, "script", 26, "burgundy", 162);
  }
  text("request the pleasure", "italic", 10, "ink", 186);
  text("of your company as they", "italic", 10, "ink", 199);
  text("celebrate their marriage", "italic", 10, "ink", 212);
  ornament(229);

  // Dates only, no times or venues: events on the same day share one line,
  // e.g. "Ceremony & Reception" for guests on the restricted list, "Reception" for everyone else.
  const days: { titles: string[]; date: string }[] = [];
  for (const v of venues) {
    const title = v.title.replace(/^the\s+/i, "").trim();
    const day = days.find((d) => d.date.trim().toLowerCase() === v.date.trim().toLowerCase());
    if (day) day.titles.push(title);
    else days.push({ titles: [title], date: v.date.trim() });
  }
  const list = days.slice(0, 3);
  const block = list.length >= 3 ? 36 : 46;
  let y = list.length >= 3 ? 256 : 264;
  for (const d of list) {
    text(d.titles.join(" & ").toUpperCase(), "display", 6.6, "olive", y, 1.4);
    text(d.date, "serif", 10, "ink", y + 15);
    y += block;
  }
  text(s.cityState.toUpperCase(), "display", 7.6, "gold", y - 2, 2.4);

  ornament(394);
  if (s.adultsOnly) {
    text("AN ADULTS-ONLY", "display", 5.8, "burgundy", 414, 1.3);
    text("CELEBRATION", "display", 5.8, "burgundy", 424, 1.3);
  }
  if (guest.general) {
    text(`Details at ${s.domain}`, "italic", 8.8, "gold", 450);
    return els;
  }
  text(`RSVP at ${s.domain}`, "italic", 8.8, "gold", 444);
  text(`Prepared for ${guest.names}`, "italic", 7.6, "soft", 462);
  if (guest.password) text(`Your password: ${guest.password}`, "italic", 7.6, "soft", 474);
  return els;
}

const hexOf = (pal: Palette) => (c: Color) => {
  const n = parseInt(pal[c].slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** How the portrait sits: slightly zoomed, bottom-aligned, the couple placed in the left part of the card. */
function photoBox(photo: Photo) {
  const h = CARD.h * PHOTO.zoom, w = (photo.w / photo.h) * h;
  const x = Math.min(0, PHOTO.coupleX - PHOTO.focusX * w);
  return { x, y: CARD.h - h, w, h };
}

// Smooth easing for the fade, so there is no visible edge where the photo ends.
const ease = (t: number) => t * t * (3 - 2 * t);
const rgba = (hexColor: string, a: number) => {
  const n = parseInt(hexColor.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a.toFixed(3)})`;
};

function drawPage(page: PDFPage, els: El[], fonts: Record<FontKey, PDFFont>, pal: Palette, photo: { img: PDFImage; box: ReturnType<typeof photoBox> } | null) {
  const H = CARD.h;
  const hex = hexOf(pal);
  if (photo) { const p = photo.box; page.drawImage(photo.img, { x: p.x, y: H - p.y - p.h, width: p.w, height: p.h }); }
  for (const e of els) {
    if (e.t === "box") {
      if (e.line) page.drawRectangle({ x: e.x, y: H - e.y - e.h, width: e.w, height: e.h, borderColor: hex(e.color), borderWidth: e.line });
      else page.drawRectangle({ x: e.x, y: H - e.y - e.h, width: e.w, height: e.h, color: hex(e.color) });
    } else if (e.t === "fade") {
      // PDF has no simple gradients here, so stack ivory layers that each run to the end of the fade.
      // Each layer adds just enough cover that the total follows the easing curve, with no hairline seams.
      const steps = 160, sw = (e.x1 - e.x0) / steps;
      let prev = 0;
      for (let i = 0; i < steps; i++) {
        const cover = Math.min(0.999, ease((i + 1) / steps));
        const a = 1 - (1 - cover) / (1 - prev);
        prev = cover;
        page.drawRectangle({ x: e.x0 + i * sw, y: 0, width: e.x1 - e.x0 - i * sw + 1, height: H, color: hex("ivory"), opacity: a });
      }
    } else if (e.t === "diamond") {
      page.drawSvgPath(`M 0 ${-e.r} L ${e.r} 0 L 0 ${e.r} L ${-e.r} 0 Z`, { x: e.cx, y: H - e.cy, color: hex(e.color) });
    } else {
      const f = fonts[e.font];
      const w = f.widthOfTextAtSize(e.text, e.size) + e.ls * e.text.length;
      page.pushOperators(setCharacterSpacing(e.ls));
      page.drawText(e.text, { x: CX - w / 2 + e.ls / 2, y: H - e.y, size: e.size, font: f, color: hex(e.color) });
      page.pushOperators(setCharacterSpacing(0));
    }
  }
}

/** One PDF with a page per guest. The photo and fonts are stored once, so a hundred cards stay small. */
export async function cardPdf(s: Settings, guests: CardGuest[], venuesOf: (g: CardGuest) => Venue[]): Promise<Uint8Array> {
  const a = await loadAssets();
  const pal = paletteOf(s);
  const ph = await loadPhoto(s.theme.images.card);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Wedding invitation · ${s.couple.names}`);
  doc.setAuthor(s.couple.names);
  doc.setCreator(s.domain);
  const fonts = Object.fromEntries(await Promise.all((Object.keys(FONT_FILES) as FontKey[]).map(async (k) => [k, await doc.embedFont(a.fonts[k], { subset: true })]))) as Record<FontKey, PDFFont>;
  const photo = ph ? { img: ph.png ? await doc.embedPng(ph.buf) : await doc.embedJpg(ph.buf), box: photoBox(ph) } : null;
  for (const g of guests) drawPage(doc.addPage([CARD.w, CARD.h]), layout(s, g, venuesOf(g), a.metrics, !!photo), fonts, pal, photo);
  return doc.save();
}

/** The same card as a 2100 x 1500 PNG (300 dpi), drawn by next/og. */
export async function cardPng(s: Settings, guest: CardGuest, venues: Venue[]): Promise<Response> {
  const { ImageResponse } = await import("next/og");
  const a = await loadAssets();
  const pal = paletteOf(s);
  const ph = await loadPhoto(s.theme.images.card);
  const k = CARD.dpi / 72;
  const p = ph ? photoBox(ph) : null;
  const els = layout(s, guest, venues, a.metrics, !!ph);
  const top = (e: Text) => {
    // Place the CSS line box (line-height 1) so its baseline lands where the PDF draws it.
    const m = a.metrics[e.font];
    const content = ((m.ascent - m.descent) / m.upm) * e.size;
    return e.y - ((e.size - content) / 2 + (m.ascent / m.upm) * e.size);
  };
  const child = (e: El, i: number) => {
    if (e.t === "fade") {
      const stops = Array.from({ length: 11 }, (_, j) => `${rgba(pal.ivory, ease(j / 10))} ${j * 10}%`).join(", ");
      return <div key={i} style={{ position: "absolute", left: e.x0 * k, top: 0, width: (e.x1 - e.x0) * k, height: CARD.h * k, display: "flex",
        backgroundImage: `linear-gradient(to right, ${stops})` }} />;
    }
    if (e.t === "box") {
      return <div key={i} style={{ position: "absolute", left: e.x * k, top: e.y * k, width: e.w * k, height: e.h * k, display: "flex",
        ...(e.line ? { border: `${e.line * k}px solid ${pal[e.color]}` } : { background: pal[e.color] }) }} />;
    }
    if (e.t === "diamond") {
      const s = e.r * Math.SQRT2 * k;
      return <div key={i} style={{ position: "absolute", left: e.cx * k - s / 2, top: e.cy * k - s / 2, width: s, height: s, background: pal[e.color], transform: "rotate(45deg)", display: "flex" }} />;
    }
    return <div key={i} style={{ position: "absolute", left: PANEL.x * k, width: PANEL.w * k, top: top(e) * k, display: "flex", justifyContent: "center",
      fontFamily: e.font, fontSize: e.size * k, lineHeight: 1, letterSpacing: e.ls * k, color: pal[e.color], whiteSpace: "nowrap",
      paddingLeft: e.ls * k }}>{e.text}</div>;
  };
  const data = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: pal.ivory }}>
        {ph && p && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`data:image/${ph.png ? "png" : "jpeg"};base64,${ph.buf.toString("base64")}`} alt="" width={p.w * k} height={p.h * k}
            style={{ position: "absolute", left: p.x * k, top: p.y * k, width: p.w * k, height: p.h * k }} />
        )}
        {els.map(child)}
      </div>
    ),
    {
      width: CARD.w * k, height: CARD.h * k,
      fonts: [
        { name: "display", data: data(a.fonts.display), weight: 400, style: "normal" },
        { name: "serif", data: data(a.fonts.serif), weight: 400, style: "normal" },
        { name: "italic", data: data(a.fonts.italic), weight: 400, style: "normal" },
        { name: "script", data: data(a.fonts.script), weight: 400, style: "normal" },
      ],
    },
  );
}
