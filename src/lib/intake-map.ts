// Turns a couple's intake (from the business website) into this site's two site_content rows:
// key 'settings' (Settings) and key 'main' (SiteContent). Pure and free of framework imports, so the
// first-start handoff and the tests share it. Anything the couple left blank keeps the default.
import { DEFAULT_SETTINGS, FONT_PAIRS, THEME_PRESETS, cleanSettings, withDefaults, type Colors, type FontPair, type Settings } from "./settings-core.ts";
import { DEFAULT_CONTENT, type Chapter, type PartyMember, type SiteContent, type Venue } from "./content-defaults.ts";
import { cleanDirection } from "./directions.ts";
import { MENU_PRESETS, cleanMenu, type MenuConfig } from "./menu.ts";
import type { Intake } from "./intake-types.ts";

const t = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// ---------- Dates and times ----------
type Ymd = { y: number; m: number; d: number };

/** Reads "2027-09-18", "9/18/2027" or "Saturday, September 18, 2027" (month names may be short). */
export function parseDay(s: string): Ymd | null {
  const v = t(s);
  let y = 0, m = 0, d = 0;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  if (r) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v))) [m, d, y] = [+r[1], +r[2], +r[3]];
  else if ((r = /([a-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i.exec(v))) {
    m = MONTHS.findIndex((n) => n.toLowerCase().startsWith(r![1].toLowerCase().slice(0, 3))) + 1;
    [d, y] = [+r[2], +r[3]];
  }
  if (!y || m < 1 || m > 12 || d < 1) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCDate() === d ? { y, m, d } : null;
}

/** Reads "2:00 PM", "2pm", "14:00" into [hour, minute]. */
export function parseTime(s: string): [number, number] | null {
  const r = /^(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?\s*m?\.?/i.exec(t(s));
  if (!r) return null;
  let h = +r[1];
  const min = r[2] ? +r[2] : 0;
  const ap = r[3]?.toLowerCase();
  if (!ap && !r[2]) return null; // a bare number is not a time
  if (ap === "p" && h < 12) h += 12;
  if (ap === "a" && h === 12) h = 0;
  return h < 24 && min < 60 ? [h, min] : null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymdKey = (a: Ymd) => a.y * 10000 + a.m * 100 + a.d;
const isoDay = (a: Ymd) => `${a.y}-${pad(a.m)}-${pad(a.d)}`;
const addDays = (a: Ymd, n: number): Ymd => { const dt = new Date(Date.UTC(a.y, a.m - 1, a.d + n)); return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }; };
/** "Saturday, September 18, 2027". */
export const longDay = (a: Ymd) => `${WEEKDAYS[new Date(Date.UTC(a.y, a.m - 1, a.d)).getUTCDay()]}, ${MONTHS[a.m - 1]} ${a.d}, ${a.y}`;
/** "6:00 PM". */
const clock = ([h, m]: [number, number]) => `${h % 12 || 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;

/** "September 18–19, 2027", "September 30 – October 1, 2027" or "September 18, 2027". */
export function dateRange(a: Ymd, b: Ymd): string {
  if (ymdKey(a) === ymdKey(b)) return `${MONTHS[a.m - 1]} ${a.d}, ${a.y}`;
  if (a.y !== b.y) return `${MONTHS[a.m - 1]} ${a.d}, ${a.y} – ${MONTHS[b.m - 1]} ${b.d}, ${b.y}`;
  if (a.m !== b.m) return `${MONTHS[a.m - 1]} ${a.d} – ${MONTHS[b.m - 1]} ${b.d}, ${a.y}`;
  return `${MONTHS[a.m - 1]} ${a.d}–${b.d}, ${a.y}`;
}

/** Minutes east of UTC that `tz` is at the given instant, e.g. -300 for Chicago in winter. */
function offsetAt(ms: number, tz: string): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" })
    .formatToParts(new Date(ms)).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const r = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  return r ? (r[1] === "-" ? -1 : 1) * (+r[2] * 60 + +(r[3] ?? 0)) : 0;
}

/** A wall-clock time in `tz` as ISO with its offset: "2027-09-18T18:00:00-05:00". */
export function zonedIso(a: Ymd, [h, m]: [number, number], tz: string): string {
  const wall = Date.UTC(a.y, a.m - 1, a.d, h, m);
  let off = offsetAt(wall, tz);
  off = offsetAt(wall - off * 60000, tz); // second pass settles days when the clocks change
  const sign = off < 0 ? "-" : "+";
  return `${isoDay(a)}T${pad(h)}:${pad(m)}:00${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
}

// ---------- Colours ----------
const HEX = /^#[0-9a-f]{6}$/i;
function mix(a: string, b: string, w: number): string {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => pad2hex(Math.round(ch(a, i) * (1 - w) + ch(b, i) * w))).join("");
}
const pad2hex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0");

/** The full theme colours from the four the couple picked; the other shades are blended from them. */
export function themeColors(c: Intake["colors"] | undefined, base: Colors): Colors {
  const pick = (v: unknown, fb: string) => (typeof v === "string" && HEX.test(v.trim()) ? v.trim().toLowerCase() : fb);
  const bg = pick(c?.bg, base.bg), accent = pick(c?.accent, base.accent), highlight = pick(c?.highlight, base.highlight), primary = pick(c?.primary, base.primary);
  const ink = mix(primary, "#151210", 0.7);
  return { bg, accent, highlight, primary, surface: mix(bg, accent, 0.15), line: mix(bg, accent, 0.3), ink, muted: mix(ink, bg, 0.35) };
}

/** The font pairing whose key or label best matches the couple's choice ("garden", "Garden", "Romantic (...)"). */
export function fontOf(font: string): FontPair {
  const f = t(font).toLowerCase();
  if (!f) return DEFAULT_SETTINGS.theme.fonts;
  const keys = Object.keys(FONT_PAIRS) as FontPair[];
  return keys.find((k) => k === f) ?? keys.find((k) => FONT_PAIRS[k].label.toLowerCase().startsWith(f) || f.startsWith(k))
    ?? keys.find((k) => FONT_PAIRS[k].label.toLowerCase().includes(f)) ?? DEFAULT_SETTINGS.theme.fonts;
}

// ---------- Settings ----------
const firstName = (full: string) => t(full).split(/\s+/)[0] ?? "";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Event days in order, with their times. Events with an unreadable date are left out. */
function eventDays(intake: Intake) {
  return (intake.events ?? []).map((e) => ({ day: parseDay(e.date), time: parseTime(e.time) }))
    .filter((e): e is { day: Ymd; time: [number, number] | null } => !!e.day)
    .sort((a, b) => ymdKey(a.day) - ymdKey(b.day) || (a.time ? a.time[0] * 60 + a.time[1] : 0) - (b.time ? b.time[0] * 60 + b.time[1] : 0));
}

function menuOf(intake: Intake, pkg: "limited" | "full"): MenuConfig {
  const off = { ...MENU_PRESETS.none.menu };
  if (pkg !== "full") return off;
  const courses = (intake.courses ?? []).map((c) => {
    const options = t(c.options).split(/\r?\n|,/).map((o) => o.trim()).filter(Boolean);
    const max = Math.max(1, Math.min(options.length, Math.floor(Number(c.max) || 1)));
    const min = Math.max(0, Math.min(max, Math.floor(Number(c.min) || 0)));
    return { key: "", label: t(c.label), options, min, max };
  }).filter((c) => c.label && c.options.length);
  if (!courses.length) return off;
  const m = cleanMenu({ enabled: true, title: t(intake.menuTitle) || "Reception menu", courses });
  return m.menu ?? off;
}

export function intakeToSettings(intake: Intake, pkg: "limited" | "full", tz = "America/Chicago"): Settings {
  const d = DEFAULT_SETTINGS;
  const p1 = t(intake.partner1), p2 = t(intake.partner2);
  const names = t(intake.names) || (firstName(p1) && firstName(p2) ? `${firstName(p1)} & ${firstName(p2)}` : "");
  const contact = t(intake.contact);
  const couple = names
    ? {
        names, partner1: p1, partner2: p2,
        monogram: names.split(/\s*(?:&|\band\b|\+)\s*/i).map((n) => n.trim()[0]?.toUpperCase() ?? "").filter(Boolean).join(" & "),
        contact: contact && !EMAIL.test(contact) && !/\d{3}/.test(contact) ? contact : names.replace(/\s*&\s*/, " or "),
      }
    : d.couple;

  const days = eventDays(intake);
  const wedding = parseDay(intake.weddingDate);
  const first = days[0] ?? (wedding ? { day: wedding, time: null } : null);
  const last = days.at(-1)?.day ?? wedding;
  const city = t(intake.city);
  const seats = Math.floor(Number(t(intake.restrictedSeats).replace(/[^\d.]/g, "")) || 0);
  const preset = THEME_PRESETS[t(intake.palette)] ? t(intake.palette) : "";
  const presetColors = preset ? THEME_PRESETS[preset].colors : d.theme.colors;
  // A named theme whose four colours were not changed keeps its own hand-picked shades.
  const same = preset && (["bg", "accent", "highlight", "primary"] as const).every((k) => intake.colors?.[k]?.toLowerCase() === presetColors[k]);

  const raw: Settings = {
    ...d,
    couple,
    when: first && last ? dateRange(first.day, last) : d.when,
    where: city ? city.split(",")[0].trim() : d.where,
    cityState: city || d.cityState,
    firstEvent: first ? zonedIso(first.day, first.time ?? [12, 0], tz) : d.firstEvent,
    accessEnds: last ? isoDay(addDays(last, 7)) : d.accessEnds,
    domain: t(intake.domain) || d.domain,
    contactEmail: EMAIL.test(contact) ? contact.toLowerCase() : d.contactEmail,
    smsProgram: names ? `${names} Wedding Updates`.slice(0, 60) : d.smsProgram,
    adultsOnly: intake.adultsOnly === true,
    restricted: t(intake.restricted) ? { enabled: true, name: t(intake.restricted), limit: seats } : { ...d.restricted, enabled: false },
    menu: menuOf(intake, pkg),
    theme: {
      ...d.theme,
      preset: same ? preset : "custom",
      colors: same ? { ...presetColors } : themeColors(intake.colors, presetColors),
      fonts: fontOf(intake.font),
      // The design direction the couple chose. An unknown or missing one stays Classic.
      direction: cleanDirection(intake.direction),
    },
  };
  const cleaned = cleanSettings(raw, withDefaults(raw), true).settings;
  // cleanSettings refuses a bad domain or email outright; fall back to the defaults for just those.
  return withDefaults(cleaned ?? cleanSettings({ ...raw, domain: d.domain, contactEmail: d.contactEmail }, withDefaults(raw), true).settings ?? raw);
}

// ---------- Content ----------
/** Splits text into paragraphs on blank lines. */
export const paragraphs = (s: string) => t(s).split(/\r?\n\s*\r?\n/).map((p) => p.trim()).filter(Boolean);
const orDefault = <T,>(v: T[], fb: T[]) => (v.length ? v : fb);

export function intakeToContent(intake: Intake): SiteContent {
  const d = structuredClone(DEFAULT_CONTENT);
  const id = (p: string, given: string | undefined, i: number) => t(given) || `${p}${i + 1}`;

  const people = (side: 1 | 2): PartyMember[] => (intake.party ?? []).filter((p) => p.side === side && t(p.name))
    .map((p, i) => ({ id: id(side === 1 ? "b" : "g", p.id, i), name: t(p.name), role: t(p.role), photo: "" }));
  const hasParty = (intake.party ?? []).some((p) => t(p.name));

  const venues: Venue[] = (intake.events ?? []).filter((e) => t(e.title) || t(e.venue)).map((e, i) => {
    const day = parseDay(e.date), time = parseTime(e.time);
    return {
      id: id("v", e.id, i), chapter: Math.max(1, Math.floor(Number(e.day) || 1)), title: t(e.title),
      date: day ? longDay(day) : t(e.date), time: time ? clock(time) : t(e.time),
      name: t(e.venue), address: t(e.address), ...(e.restricted ? { restricted: true } : {}),
    };
  });

  const chapterNums = [...new Set([...(intake.days ?? []).map((x) => Math.floor(Number(x.day) || 1)), ...venues.map((v) => v.chapter)])].sort((a, b) => a - b);
  const chapters: Chapter[] = chapterNums.map((n) => {
    const day = (intake.days ?? []).find((x) => Math.floor(Number(x.day) || 1) === n);
    const colors = (day?.colors ?? []).map(([name, hex]) => [t(name), t(hex).toLowerCase()] as [string, string]).filter(([, hex]) => HEX.test(hex));
    return { n, dress: t(day?.dress), groups: colors.length ? [{ title: "Our colors", colors }] : [], board: "", image: "" };
  });

  const hotels = (intake.hotels ?? []).filter((h) => t(h.name)).map((h, i) => ({ id: id("h", h.id, i), name: t(h.name), address: t(h.address), link: t(h.link), note: t(h.note) }));
  const todo = (intake.todo ?? []).filter((x) => t(x.title)).map((x, i) => ({ id: id("t", x.id, i), title: t(x.title), when: "", address: "", link: t(x.link), note: t(x.note) }));
  const travelGiven = t(intake.airport) || t(intake.travelNotes);
  const headings = (intake.partyHeadings ?? []).map(t);
  const registry = t(intake.registry);

  return {
    ...d,
    home: { tagline: t(intake.tagline) || d.home.tagline },
    story: {
      title: d.story.title,
      intro: orDefault(paragraphs(intake.howWeMet), d.story.intro),
      proposalTitle: t(intake.proposalTitle) || d.story.proposalTitle,
      proposal: orDefault(paragraphs(intake.proposal), d.story.proposal),
      closing: orDefault(paragraphs(intake.closing), d.story.closing),
    },
    traditions: { title: d.traditions.title, text: orDefault(paragraphs(intake.traditions), d.traditions.text) },
    party: {
      bridesmaids: hasParty ? people(1) : d.party.bridesmaids,
      groomsmen: hasParty ? people(2) : d.party.groomsmen,
      headings: [headings[0] || d.party.headings[0], headings[1] || d.party.headings[1]],
    },
    venues: orDefault(venues, d.venues),
    chapters: venues.length || chapters.length ? chapters : d.chapters,
    // The sample airport is Raleigh's, so a couple who names their own gets none of it.
    travel: travelGiven ? { airport: t(intake.airport), airportAddress: "", notes: t(intake.travelNotes) } : d.travel,
    hotels: orDefault(hotels, d.hotels),
    todo: orDefault(todo, d.todo),
    gifts: {
      amazon: /^https?:\/\//i.test(registry) ? registry : d.gifts.amazon,
      message: t(intake.giftMessage) || d.gifts.message,
      zelle: { handle: t(intake.zelle), qr: "" },
      venmo: { handle: t(intake.venmo), qr: "" },
      cashapp: { handle: t(intake.cashapp), qr: "" },
    },
  };
}
