// A client's settings: who the couple is, their dates, menu and look. Pure and client-safe; the database
// copy is read by settings.ts. Each client deployment has its own database, so this is one couple's data.
import { MENU_PRESETS, cleanMenu, type MenuConfig } from "./menu.ts";
import type { Brand } from "./templates.ts";
import { DEFAULT_DIRECTION, cleanDirection, directionVars, type DirectionId } from "./directions.ts";

export type Colors = {
  bg: string; surface: string; accent: string; primary: string; highlight: string; ink: string; muted: string; line: string;
};
export const COLOR_LABELS: Record<keyof Colors, string> = {
  bg: "Background", surface: "Band / panel", accent: "Accent (lines, monogram)", primary: "Buttons",
  highlight: "Highlight (headings, seal)", ink: "Text", muted: "Soft text", line: "Borders",
};

/** Font pairings loaded by the root layout. Display = headings, serif = body, script = names. All OFL. */
export const FONT_PAIRS = {
  classic: { label: "Classic (Bodoni · Cormorant · Pinyon)", display: "--f-bodoni", serif: "--f-cormorant", script: "--f-pinyon" },
  romantic: { label: "Romantic (Playfair · Lora · Great Vibes)", display: "--f-playfair", serif: "--f-lora", script: "--f-greatvibes" },
  garden: { label: "Garden (Cormorant · EB Garamond · Parisienne)", display: "--f-cormorant", serif: "--f-ebgaramond", script: "--f-parisienne" },
  modern: { label: "Modern (Cinzel · Raleway · Allura)", display: "--f-cinzel", serif: "--f-raleway", script: "--f-allura" },
  coastal: { label: "Coastal (Cormorant · Raleway · Parisienne)", display: "--f-cormorant", serif: "--f-raleway", script: "--f-parisienne" },
  boho: { label: "Boho (Playfair · DM Sans · Allura)", display: "--f-playfair", serif: "--f-dmsans", script: "--f-allura" },
  noir: { label: "Noir (Cinzel · Cormorant · Allura)", display: "--f-cinzel", serif: "--f-cormorant", script: "--f-allura" },
  crest: { label: "Crest (Playfair · EB Garamond · Pinyon)", display: "--f-playfair", serif: "--f-ebgaramond", script: "--f-pinyon" },
  heritage: { label: "Heritage (Playfair · Lora · Pinyon)", display: "--f-playfair", serif: "--f-lora", script: "--f-pinyon" },
  royal: { label: "Royal (Cinzel · Cormorant · Pinyon)", display: "--f-cinzel", serif: "--f-cormorant", script: "--f-pinyon" },
} as const;
export type FontPair = keyof typeof FONT_PAIRS;

export const THEME_PRESETS: Record<string, { label: string; colors: Colors; fonts: FontPair }> = {
  ivoryMerlot: {
    label: "Ivory & Merlot",
    colors: { bg: "#f5f1e8", surface: "#e9dfc9", accent: "#a88b5a", primary: "#454a38", highlight: "#5c1f26", ink: "#2a2521", muted: "#6b6257", line: "#d9ccb1" },
    fonts: "classic",
  },
  sageBlush: {
    label: "Sage & Blush",
    colors: { bg: "#f7f4ef", surface: "#e6ebe0", accent: "#b89a7a", primary: "#6f7f64", highlight: "#b5677a", ink: "#2e2b28", muted: "#6d6a63", line: "#d8d6cc" },
    fonts: "garden",
  },
  midnightGold: {
    label: "Midnight & Gold",
    colors: { bg: "#f6f3ec", surface: "#e4e1d8", accent: "#b8954a", primary: "#1f2c4c", highlight: "#1f2c4c", ink: "#1d1f24", muted: "#5d6170", line: "#d5cfbf" },
    fonts: "modern",
  },
  jewelGold: {
    label: "Jewel & Gold",
    colors: { bg: "#fbf5e6", surface: "#f1e3bf", accent: "#c08a1f", primary: "#1f5c46", highlight: "#8c2a1e", ink: "#2a1a14", muted: "#6f5a4c", line: "#e4d3a8" },
    fonts: "heritage",
  },
  gardenSage: {
    label: "Garden Sage",
    colors: { bg: "#f4f6ef", surface: "#e3eadb", accent: "#8aa07c", primary: "#5d6e52", highlight: "#a2536a", ink: "#2b2e26", muted: "#626a58", line: "#cfd8c4" },
    fonts: "garden",
  },
  roseBlush: {
    label: "Rose & Blush",
    colors: { bg: "#fbf3f1", surface: "#f3dfdc", accent: "#c98d93", primary: "#9a4f5d", highlight: "#9a4f5d", ink: "#3a2b2d", muted: "#7a6468", line: "#ecd3d1" },
    fonts: "romantic",
  },
  desertClay: {
    label: "Desert Clay",
    colors: { bg: "#f6ece0", surface: "#ecd6c0", accent: "#c4825a", primary: "#9a4b30", highlight: "#9a4b30", ink: "#3a2a22", muted: "#7a6558", line: "#e0c9b4" },
    fonts: "boho",
  },
  noirGold: {
    label: "Noir & Gold",
    colors: { bg: "#14120f", surface: "#201d18", accent: "#c9a45c", primary: "#c9a45c", highlight: "#d8b66e", ink: "#efe6d2", muted: "#b3a98f", line: "#3a3426" },
    fonts: "noir",
  },
  royalNavy: {
    label: "Navy & Gold",
    colors: { bg: "#faf6ec", surface: "#efe6cf", accent: "#b8923f", primary: "#1d2a4d", highlight: "#1d2a4d", ink: "#1d2740", muted: "#5a6070", line: "#e0d4b4" },
    fonts: "crest",
  },
  royalBurgundy: {
    label: "Royal Burgundy & Gold",
    colors: { bg: "#f8f3ea", surface: "#eeddd2", accent: "#b8923f", primary: "#6b1324", highlight: "#6b1324", ink: "#2a1a1c", muted: "#75605a", line: "#e3cab0" },
    fonts: "royal",
  },
  royalPurple: {
    label: "Royal Purple & Gold",
    colors: { bg: "#f7f3ec", surface: "#e9dfe6", accent: "#b8923f", primary: "#4a2459", highlight: "#4a2459", ink: "#271c2c", muted: "#6d6175", line: "#ddd0e0" },
    fonts: "royal",
  },
  royalEmerald: {
    label: "Royal Emerald & Gold",
    colors: { bg: "#f6f4e9", surface: "#deeadd", accent: "#b8923f", primary: "#1a5c3e", highlight: "#1a5c3e", ink: "#1c2a20", muted: "#586b60", line: "#cfe2d2" },
    fonts: "royal",
  },
  seaGlass: {
    label: "Sea Glass & Coral",
    colors: { bg: "#f4f9fa", surface: "#dcecef", accent: "#7fb3c1", primary: "#2a6f82", highlight: "#b0533a", ink: "#1f3a45", muted: "#5b7480", line: "#cfe3e8" },
    fonts: "coastal",
  },
  terracotta: {
    label: "Terracotta & Cream",
    colors: { bg: "#f8f2ea", surface: "#efdfcf", accent: "#c28a5c", primary: "#8b4a2f", highlight: "#8b4a2f", ink: "#2b211c", muted: "#76655a", line: "#e0cdb9" },
    fonts: "romantic",
  },
};

/** Images used around the site. Empty = a soft colour panel from the theme instead. */
export type ThemeImages = {
  gate: string; home: string; story: string; storyPhoto: string; celebration: string; circle: string;
  attire: string; stay: string; love: string; share: string; card: string;
  /** A repeating motif tile for the Heritage design bands and dividers. */
  pattern: string;
};
export const IMAGE_LABELS: Record<keyof ThemeImages, string> = {
  gate: "Password page background", home: "Home page photo", story: "Our story banner", storyPhoto: "Proposal photo",
  celebration: "Celebration banner", circle: "Bridal party photo", attire: "Attire banner", stay: "Your stay banner",
  love: "With love banner", share: "Share memories banner", card: "Printed card portrait (tall)",
  pattern: "Pattern tile (Heritage design: a small repeating motif, wide and short)",
};

/** The guest website's menu, in order. `fixed` pages are always shown (guests need them). */
export const GUEST_PAGES = [
  { path: "/home", label: "Home", fixed: true },
  { path: "/our-story", label: "The Beginning", fixed: false },
  { path: "/celebration", label: "The Celebration", fixed: true },
  { path: "/inner-circle", label: "The Inner Circle", fixed: false },
  { path: "/attire", label: "Dressed for the Occasion", fixed: false },
  { path: "/your-stay", label: "Your Stay", fixed: false },
  { path: "/share", label: "Share Memories", fixed: false },
  { path: "/with-love", label: "With Love", fixed: true },
  { path: "/reservation", label: "Your Reservation", fixed: true },
] as const;
export type GuestPath = (typeof GUEST_PAGES)[number]["path"];

export const MEAL_CHANGE_DAYS = [0, 90, 120] as const;
export type MealChangeDays = (typeof MEAL_CHANGE_DAYS)[number];
export const cleanMealDays = (v: unknown): MealChangeDays => (Number(v) === 0 ? 0 : Number(v) === 90 ? 90 : 120);

/** The home page hero: "split" (photo beside the names, today's default) or "full-bleed" (photo fills the screen). */
export const HOME_LAYOUTS = ["split", "full-bleed"] as const;
export type HomeLayout = (typeof HOME_LAYOUTS)[number];
export const DEFAULT_HOME_LAYOUT: HomeLayout = "split";
export const cleanHomeLayout = (v: unknown, fallback: HomeLayout = DEFAULT_HOME_LAYOUT): HomeLayout =>
  (HOME_LAYOUTS as readonly string[]).includes(v as string) ? (v as HomeLayout) : fallback;

/** The home-page photo's colour treatment. */
export const HOME_PHOTO_STYLES = ["color", "grayscale"] as const;
export type HomePhotoStyle = (typeof HOME_PHOTO_STYLES)[number];
export const DEFAULT_HOME_PHOTO_STYLE: HomePhotoStyle = "color";
export const cleanHomePhotoStyle = (v: unknown, fallback: HomePhotoStyle = DEFAULT_HOME_PHOTO_STYLE): HomePhotoStyle =>
  (HOME_PHOTO_STYLES as readonly string[]).includes(v as string) ? (v as HomePhotoStyle) : fallback;

export type Settings = {
  couple: { names: string; monogram: string; partner1: string; partner2: string; contact: string };
  when: string; where: string; cityState: string;
  /** Start of the first event, ISO with offset, for the countdown. */
  firstEvent: string;
  /** Last day guests can sign in (YYYY-MM-DD), usually a week after the wedding. */
  accessEnds: string;
  domain: string; contactEmail: string; smsProgram: string; policyEffective: string;
  adultsOnly: boolean;
  /** An event only some guests are invited to (for example the church ceremony). */
  restricted: { enabled: boolean; name: string; limit: number };
  menu: MenuConfig;
  /** Attending guests may change their meal choices once, until this many days before the wedding (0 = never). Signature. */
  mealChange: { days: MealChangeDays };
  theme: { preset: string; colors: Colors; fonts: FontPair; images: ThemeImages; direction: DirectionId; homeLayout: HomeLayout; homePhotoStyle: HomePhotoStyle };
  media: { saveTheDate: string; engagement: string };
  /** The couple's own names for menu items (blank = the standard name), and optional pages left out. */
  nav: { labels: Partial<Record<GuestPath, string>>; hidden: GuestPath[] };
};

const NO_IMAGES: ThemeImages = { gate: "", home: "", story: "", storyPhoto: "", celebration: "", circle: "", attire: "", stay: "", love: "", share: "", card: "", pattern: "" };

/** The demo couple. Every new client starts from here and changes it on the Settings page. */
export const DEFAULT_SETTINGS: Settings = {
  couple: { names: "Ada & Tobi", monogram: "A & T", partner1: "Ada Mensah", partner2: "Tobi Adeyemi", contact: "Ada or Tobi" },
  when: "September 18–19, 2027",
  where: "Raleigh",
  cityState: "Raleigh, NC",
  firstEvent: "2027-09-18T18:00:00-04:00",
  accessEnds: "2027-09-26",
  domain: "demo.example.com",
  contactEmail: "hello@example.com",
  smsProgram: "Ada & Tobi Wedding Updates",
  policyEffective: "December 1, 2026",
  adultsOnly: false,
  restricted: { enabled: true, name: "Church ceremony", limit: 150 },
  menu: MENU_PRESETS.plated3.menu,
  mealChange: { days: 120 },
  theme: { preset: "ivoryMerlot", ...THEME_PRESETS.ivoryMerlot, images: NO_IMAGES, direction: DEFAULT_DIRECTION, homeLayout: DEFAULT_HOME_LAYOUT, homePhotoStyle: DEFAULT_HOME_PHOTO_STYLE },
  media: { saveTheDate: "", engagement: "" },
  nav: { labels: {}, hidden: [] },
};

// ---------- Cleaning what the admin page sends ----------
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const hex = (v: unknown, fallback: string) => { const s = str(v, 7); return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : fallback; };
/** Stored images are always our own uploads (/files/content/...) or bundled demo art (/demo/...). */
export const cleanImage = (v: unknown) => { const s = str(v, 300); return /^\/(files\/content|demo)\/[\w./-]+$/.test(s) && !s.includes("..") ? s : ""; };
const media = (v: unknown) => { const s = str(v, 500); return /^(https:\/\/|\/files\/content\/)[^\s"'<>]+$/.test(s) ? s : ""; };
const day = (v: unknown, fallback: string) => { const s = str(v, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : fallback; };
const iso = (v: unknown, fallback: string) => { const s = str(v, 40); return !Number.isNaN(Date.parse(s)) && /^\d{4}-\d{2}-\d{2}T/.test(s) ? s : fallback; };

/** Settings saved before a field existed get that field from the defaults. */
export function withDefaults(saved: Partial<Settings> | null | undefined): Settings {
  const s = (saved ?? {}) as Partial<Settings>;
  const d = DEFAULT_SETTINGS;
  return {
    ...d, ...s,
    couple: { ...d.couple, ...s.couple },
    restricted: { ...d.restricted, ...s.restricted },
    menu: s.menu ?? d.menu,
    mealChange: { days: cleanMealDays(s.mealChange?.days ?? d.mealChange.days) },
    theme: { ...d.theme, ...s.theme, colors: { ...d.theme.colors, ...s.theme?.colors }, images: { ...d.theme.images, ...s.theme?.images }, direction: cleanDirection(s.theme?.direction), homeLayout: cleanHomeLayout(s.theme?.homeLayout), homePhotoStyle: cleanHomePhotoStyle(s.theme?.homePhotoStyle) },
    media: { ...d.media, ...s.media },
    nav: { labels: { ...s.nav?.labels }, hidden: s.nav?.hidden ?? [] },
  };
}

/** A page's name in this couple's menu. */
export const pageLabel = (s: Settings, path: GuestPath) => s.nav.labels[path] || GUEST_PAGES.find((p) => p.path === path)!.label;

/** The menu as [path, name] pairs, without pages the couple hid. */
export const navItems = (s: Settings): [GuestPath, string][] =>
  GUEST_PAGES.filter((p) => p.fixed || !s.nav.hidden.includes(p.path)).map((p) => [p.path, pageLabel(s, p.path)]);

/**
 * Rebuilds settings from what the browser sent, keeping only known fields of the right shape.
 * `canTheme` is false for the couple: they can change their facts and menu, Henskville changes the look.
 */
export function cleanSettings(raw: unknown, prev: Settings, canTheme: boolean): { settings?: Settings; error?: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const o = (v: unknown) => (v ?? {}) as Record<string, unknown>;
  const c = o(r.couple), rs = o(r.restricted), th = o(r.theme), md = o(r.media), nv = o(r.nav);
  const labels: Partial<Record<GuestPath, string>> = {};
  for (const p of GUEST_PAGES) { const l = str(o(nv.labels)[p.path], 40); if (l && l !== p.label) labels[p.path] = l; }
  const hiddenIn = Array.isArray(nv.hidden) ? nv.hidden : [];
  const hidden = GUEST_PAGES.filter((p) => !p.fixed && hiddenIn.includes(p.path)).map((p) => p.path);
  const names = str(c.names, 80);
  if (!names) return { error: "Please enter the couple's names." };
  const domain = str(r.domain, 100).toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (domain && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return { error: "The domain should look like ournames.com." };
  const email = str(r.contactEmail, 120).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Please enter a valid contact email." };
  const m = cleanMenu(r.menu);
  if (m.error) return { error: m.error };
  const fonts = (Object.keys(FONT_PAIRS) as FontPair[]).includes(th.fonts as FontPair) ? (th.fonts as FontPair) : prev.theme.fonts;
  const direction = cleanDirection(th.direction, prev.theme.direction);
  const homeLayout = cleanHomeLayout(th.homeLayout, prev.theme.homeLayout);
  const homePhotoStyle = cleanHomePhotoStyle(th.homePhotoStyle, prev.theme.homePhotoStyle);
  const colors = Object.fromEntries((Object.keys(prev.theme.colors) as (keyof Colors)[]).map((k) => [k, hex(o(th.colors)[k], prev.theme.colors[k])])) as Colors;
  const images = Object.fromEntries((Object.keys(NO_IMAGES) as (keyof ThemeImages)[]).map((k) => [k, cleanImage(o(th.images)[k])])) as ThemeImages;
  const settings: Settings = {
    couple: {
      names, monogram: str(c.monogram, 12) || names.split(/\s*&\s*/).map((n) => n[0] ?? "").join(" & "),
      partner1: str(c.partner1, 80), partner2: str(c.partner2, 80), contact: str(c.contact, 80) || names.replace("&", "or"),
    },
    when: str(r.when, 80), where: str(r.where, 80), cityState: str(r.cityState, 80),
    firstEvent: iso(r.firstEvent, prev.firstEvent), accessEnds: day(r.accessEnds, prev.accessEnds),
    domain: domain || prev.domain, contactEmail: email || prev.contactEmail,
    smsProgram: str(r.smsProgram, 60) || `${names} Wedding Updates`, policyEffective: str(r.policyEffective, 40) || prev.policyEffective,
    adultsOnly: r.adultsOnly === true,
    restricted: { enabled: rs.enabled === true, name: str(rs.name, 60) || "Ceremony", limit: Math.max(0, Math.min(5000, Math.floor(Number(rs.limit) || 0))) },
    menu: m.menu!,
    mealChange: { days: cleanMealDays(o(r.mealChange).days ?? prev.mealChange.days) },
    theme: canTheme ? { preset: str(th.preset, 30), colors, fonts, images, direction, homeLayout, homePhotoStyle } : prev.theme,
    media: canTheme ? { saveTheDate: media(md.saveTheDate), engagement: media(md.engagement) } : prev.media,
    nav: { labels, hidden },
  };
  return { settings };
}

/** CSS custom properties for a theme, written on <html> by the root layout. */
export function themeVars(t: Settings["theme"]): Record<string, string> {
  const f = FONT_PAIRS[t.fonts] ?? FONT_PAIRS.classic;
  return {
    "--c-bg": t.colors.bg, "--c-surface": t.colors.surface, "--c-accent": t.colors.accent, "--c-primary": t.colors.primary,
    "--c-highlight": t.colors.highlight, "--c-ink": t.colors.ink, "--c-muted": t.colors.muted, "--c-line": t.colors.line,
    "--font-display": `var(${f.display})`, "--font-serif": `var(${f.serif})`, "--font-script": `var(${f.script})`,
    // The design direction's shapes and ornaments. Classic writes none, so it stays exactly as it was.
    ...directionVars(t.direction, t.images?.pattern ?? ""),
  };
}

/** How light a #rrggbb colour is (WCAG relative luminance), and the contrast between two of them. */
const luminance = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Black and deep gold on ivory: how a dark theme (Black-Tie Noir) looks on paper. */
const DARK_THEME_ON_PAPER: Colors = { bg: "#f6f1e6", surface: "#eadfc6", accent: "#8a6a2a", primary: "#1b1814", highlight: "#7a5a1e", ink: "#1b1814", muted: "#6b6257", line: "#d9ccb1" };

/** The colours for emails and menu PDFs, which are white pages. A dark theme's pale text would vanish there. */
export const paperColors = (c: Colors): Colors => (contrast(c.ink, "#ffffff") >= 4.5 ? c : DARK_THEME_ON_PAPER);

/** What the email and text templates need. */
export const brandOf = (s: Settings): Brand => ({
  names: s.couple.names, monogram: s.couple.monogram, when: s.when, where: s.where, domain: s.domain,
  adultsOnly: s.adultsOnly, smsProgram: s.smsProgram, colors: paperColors(s.theme.colors),
});

/** Background for a photo slot: the uploaded image, or a soft gradient in the theme colours. */
export const photoBg = (src: string) =>
  src ? `url(${src})` : "linear-gradient(150deg, var(--c-highlight), color-mix(in srgb, var(--c-primary) 70%, var(--c-accent)))";
