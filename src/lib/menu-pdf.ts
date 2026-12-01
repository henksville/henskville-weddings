// Printable PDFs for the caterer: the reception menu tally, and every confirmed guest with their meal choices.
// Pure (no server-only imports): takes the data and the font files, returns PDF bytes, so tests can build real PDFs.
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { courseRule, type MenuChoice, type MenuConfig } from "./menu.ts";

export type MenuPdfPerson = { party: string; name: string; last: string; choice: MenuChoice | null; note: string | null };
export type MenuPdfData = { couple: string; when: string; menu: MenuConfig; people: MenuPdfPerson[]; generatedAt: string };
export type MenuPdfFonts = { display: Uint8Array; serif: Uint8Array; italic: Uint8Array };
export type MenuPdfColors = { ink: string; soft: string; accent: string; highlight: string; line: string };
type FontKey = keyof MenuPdfFonts;

export const DEFAULT_PDF_COLORS: MenuPdfColors = { ink: "#2b2622", soft: "#6f665d", accent: "#a88b5a", highlight: "#7a2e2e", line: "#d9d0c3" };

/** How many of each dish, per course, from the people who have chosen. */
export function tallyOf(menu: MenuConfig, people: MenuPdfPerson[]) {
  const chosen = people.filter((p) => p.choice);
  return {
    guests: people.length,
    chosen: chosen.length,
    courses: menu.courses.map((c) => {
      const items = c.options.map((o) => ({ dish: o, count: chosen.filter((p) => (p.choice?.[c.key] ?? []).includes(o)).length }));
      return { label: c.label, rule: courseRule(c), items, picks: items.reduce((s, x) => s + x.count, 0), multi: c.max > 1 };
    }),
  };
}

const hex = (h: string): RGB => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
  const n = m ? parseInt(m[1], 16) : 0x333333;
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** Groups people into parties (in their party order), parties sorted by the first person's last name. */
export function partiesOf(people: MenuPdfPerson[]) {
  const map = new Map<string, MenuPdfPerson[]>();
  for (const p of people) map.set(p.party, [...(map.get(p.party) ?? []), p]);
  return [...map.values()].sort((a, b) => a[0].last.localeCompare(b[0].last, "en", { sensitivity: "base" }) || a[0].name.localeCompare(b[0].name));
}

export async function buildMenuPdf(kind: "tally" | "guests", data: MenuPdfData, fontFiles: MenuPdfFonts, colors: MenuPdfColors = DEFAULT_PDF_COLORS): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`${data.couple}: ${kind === "tally" ? "reception menu tally" : "guest meal choices"}`);
  doc.setCreator("Henskville LLC");
  const keys = Object.keys(fontFiles) as FontKey[];
  const fonts = Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await doc.embedFont(fontFiles[k], { subset: true })]))) as Record<FontKey, PDFFont>;
  const glyphs = Object.fromEntries(keys.map((k) => [k, fontkit.create(Buffer.from(fontFiles[k])) as unknown as { hasGlyphForCodePoint: (c: number) => boolean }])) as Record<FontKey, { hasGlyphForCodePoint: (c: number) => boolean }>;
  const C = { ink: hex(colors.ink), soft: hex(colors.soft), accent: hex(colors.accent), highlight: hex(colors.highlight), line: hex(colors.line) };

  /** Text the font can draw: letters it lacks lose their accent (ọ → o), anything else becomes "?". */
  const safe = (f: FontKey, text: string) => [...text.replace(/[\r\n\t]+/g, " ")].map((ch) => {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x20) return "";
    if (glyphs[f].hasGlyphForCodePoint(cp)) return ch;
    const base = ch.normalize("NFD").replace(/\p{M}/gu, "");
    return [...base].every((b) => glyphs[f].hasGlyphForCodePoint(b.codePointAt(0)!)) ? base : "?";
  }).join("");
  const width = (f: FontKey, t: string, size: number) => fonts[f].widthOfTextAtSize(t, size);
  /** Splits text into lines no wider than `max` (long words are broken). */
  const wrap = (f: FontKey, text: string, size: number, max: number): string[] => {
    const out: string[] = [];
    let line = "";
    for (const word of safe(f, text).split(/\s+/).filter(Boolean)) {
      const tryLine = line ? `${line} ${word}` : word;
      if (width(f, tryLine, size) <= max) { line = tryLine; continue; }
      if (line) out.push(line);
      let w = word;
      while (width(f, w, size) > max && w.length > 1) {
        let i = w.length - 1;
        while (i > 1 && width(f, w.slice(0, i), size) > max) i--;
        out.push(w.slice(0, i)); w = w.slice(i);
      }
      line = w;
    }
    if (line) out.push(line);
    return out.length ? out : [""];
  };
  const text = (page: PDFPage, f: FontKey, t: string, x: number, y: number, size: number, color = C.ink) =>
    page.drawText(safe(f, t), { x, y, size, font: fonts[f], color });

  const landscape = kind === "guests";
  const W = landscape ? 792 : 612, H = landscape ? 612 : 792, M = landscape ? 40 : 54, BOTTOM = M + 24;
  const title = kind === "tally" ? `${data.menu.title} tally` : "Guest meal choices";

  /** A new page with the header. Returns the y where content starts. */
  const newPage = (cont = false): [PDFPage, number] => {
    const page = doc.addPage([W, H]);
    let y = H - M;
    text(page, "display", data.couple, M, y - 18, cont ? 14 : 22);
    y -= cont ? 26 : 34;
    text(page, "italic", `${title}${cont ? " (continued)" : ""}`, M, y - 12, cont ? 11 : 14, C.accent);
    const meta = `${data.when} · Generated ${data.generatedAt}`;
    text(page, "serif", meta, W - M - width("serif", safe("serif", meta), 9), y - 12, 9, C.soft);
    y -= 22;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: C.accent });
    return [page, y - 16];
  };

  const t = tallyOf(data.menu, data.people);
  const summary = `${t.guests} confirmed guest${t.guests === 1 ? "" : "s"} · ${t.chosen} with meals chosen${t.guests - t.chosen ? ` · ${t.guests - t.chosen} still to choose` : ""}`;

  /** The tally, from `y` down, continuing on new pages as needed. */
  const drawTally = (start: [PDFPage, number]) => {
    let [page, y] = start;
    text(page, "serif", summary, M, y - 12, 12);
    y -= 30;
    for (const c of t.courses) {
      const need = 22 + c.items.length * 17 + 10;
      if (y - Math.min(need, 80) < BOTTOM) [page, y] = newPage(true);
      text(page, "display", c.label, M, y - 13, 13);
      const rule = `${c.rule.toLowerCase()}${c.multi ? ` · ${c.picks} picks in all` : ""}`;
      text(page, "italic", rule, M + width("display", safe("display", c.label), 13) + 10, y - 13, 10, C.soft);
      y -= 24;
      for (const it of c.items) {
        if (y - 17 < BOTTOM) { [page, y] = newPage(true); }
        const n = String(it.count);
        const right = Math.min(W - M, M + 470); // keeps dot leaders readable on landscape pages
        const nx = right - width("display", n, 12);
        const dish = wrap("serif", it.dish, 11.5, nx - M - 60)[0];
        text(page, "serif", dish, M + 14, y - 12, 11.5, it.count ? C.ink : C.soft);
        const dx = M + 14 + width("serif", dish, 11.5) + 6;
        const dots = Math.max(0, Math.floor((nx - 8 - dx) / width("serif", ".", 11.5)));
        if (dots > 2) text(page, "serif", ".".repeat(dots), dx, y - 12, 11.5, C.line);
        text(page, "display", n, nx, y - 12, 12, it.count ? C.ink : C.soft);
        y -= 17;
      }
      y -= 12;
    }
    return [page, y] as [PDFPage, number];
  };

  if (kind === "tally") {
    if (!data.people.length) { const [p, y] = newPage(); text(p, "italic", "No confirmed guests yet.", M, y - 14, 13, C.soft); }
    else drawTally(newPage());
  } else {
    const courses = data.menu.courses;
    const guestW = 150, noteW = 170;
    const courseW = (W - 2 * M - guestW - noteW) / Math.max(1, courses.length);
    const cols = [{ label: "Guest", w: guestW }, ...courses.map((c) => ({ label: c.label, w: courseW })), { label: "Allergies & notes", w: noteW }];
    const SIZE = 10, LH = 12.5, PAD = 5;
    const header = (page: PDFPage, y: number) => {
      let x = M;
      for (const c of cols) { text(page, "display", wrap("display", c.label, 9, c.w - 6)[0], x, y - 11, 9, C.accent); x += c.w; }
      page.drawLine({ start: { x: M, y: y - 17 }, end: { x: W - M, y: y - 17 }, thickness: 0.6, color: C.accent });
      return y - 22;
    };
    let [page, y] = newPage();
    if (!data.people.length) text(page, "italic", "No confirmed guests yet.", M, y - 14, 13, C.soft);
    else {
      text(page, "serif", summary, M, y - 12, 11);
      y = header(page, y - 24);
      for (const party of partiesOf(data.people)) {
        party.forEach((p, i) => {
          const cells: { lines: string[]; f: FontKey; color: RGB }[] = [
            { lines: wrap("serif", p.name, SIZE, guestW - 8), f: "serif", color: C.ink },
            ...courses.map((c, ci) => (!p.choice
              ? { lines: ci === 0 ? wrap("italic", "No meal chosen", SIZE, courseW - 8) : [""], f: "italic" as FontKey, color: C.highlight }
              : { lines: wrap("serif", (p.choice[c.key] ?? []).join(", ") || "—", SIZE, courseW - 8), f: "serif" as FontKey, color: C.ink })),
            { lines: i === 0 && p.note ? wrap("italic", p.note, SIZE, noteW - 6) : [""], f: "italic", color: C.soft },
          ];
          const h = Math.max(...cells.map((c) => c.lines.length)) * LH + PAD * 2;
          if (y - h < BOTTOM) { [page, y] = newPage(true); y = header(page, y); }
          if (i === 0) page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.4, color: C.line });
          let x = M;
          cells.forEach((c, ci) => {
            c.lines.forEach((ln, li) => text(page, c.f, ln, x, y - PAD - 9 - li * LH, SIZE, c.color));
            x += cols[ci].w;
          });
          y -= h;
        });
      }
      // The tally on its own page at the end, so this list can be used on its own.
      [page, y] = newPage(true);
      text(page, "display", `${data.menu.title} tally`, M, y - 14, 14, C.accent);
      drawTally([page, y - 26]);
    }
  }

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const foot = `Page ${i + 1} of ${pages.length} · Prepared for the caterer · Private guest information`;
    const { width: pw } = p.getSize();
    text(p, "serif", foot, (pw - width("serif", foot, 8.5)) / 2, M - 6, 8.5, C.soft);
  });
  return doc.save();
}
