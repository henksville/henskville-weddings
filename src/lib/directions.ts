// Design directions: complete looks for the guest website. A direction sets the shape of buttons, cards and photo
// frames, the divider between sections, the spacing of capital labels and the weight of headings. It sits under the
// client's own colours, fonts and photos, which still apply on top. Pure and client-safe.
//
// Classic uses the default shapes in globals.css, so it only adds its artwork. Every other direction is a short list of
// --d-* CSS variables that globals.css, guest.css, pages.css and royal.css read.

/** An inline wave used as a divider mask (colour comes from the element, the shape from the mask). */
const wave = (h: number, amp: number, len: number) => {
  const m = h / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${len}" height="${h}" viewBox="0 0 ${len} ${h}"><path d="M0 ${m} Q${len / 4} ${m - amp} ${len / 2} ${m} T${len} ${m}" fill="none" stroke="black" stroke-width="1.4"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") repeat-x center / ${len}px ${h}px`;
};

/** A faint paper grain laid over the page background. */
const grain = () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .22  0 0 0 0 .12  0 0 0 .09 0"/></filter><rect width="160" height="160" filter="url(#n)"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

/** The Royal designs' palace artwork, faded into the page header and page background (.g-top and .g-shell in royal.css). */
const palaceArt = (art: "burgundy" | "purple" | "emerald") => ({
  "--d-head-art": ["left", "right", "centre"].map((part) => `url("/royal/header-${art}-${part}.webp")`).join(", ") + ", linear-gradient(#e6d5c0, #e6d5c0)", // the last layer is the palace wall
  "--d-head-show": "block",
  "--d-head-z": "40", // above the page, so the phone menu still opens over it
  "--d-head-pad": "clamp(1.3rem, 3.2vw, 3rem)",
  "--d-head-side": "max(2.6rem, 8vw)",
  "--d-head-max": "none",
  "--d-nav": "var(--c-ink)",
  "--d-mono": "var(--c-primary)",
  "--d-dark-label": "var(--c-light-text)", // small labels on dark cards: the jewel colour would vanish there
  "--d-scene-show": "block",
  "--d-scene-art": ["left", "right", "fountain"].map((part) => `url("/royal/scene-${art}-${part}.webp")`).join(", "),
  "--d-scene-band": "color-mix(in srgb, var(--c-surface) 50%, transparent)", // lets the palace show through tinted sections
});

/** The other designs' artwork, used the same way: top corners in the header, sides and centrepiece behind the page. */
const lookArt = (id: "classic" | "coastal" | "garden" | "romantic" | "boho" | "noir" | "heritage" | "crest", opacity = ".32") => ({
  "--d-head-art": `url("/looks/${id}/head-left.webp"), url("/looks/${id}/head-right.webp")`,
  "--d-head-show": "block",
  "--d-head-filter": "none",
  "--d-head-clear": "color-mix(in srgb, var(--c-bg) 76%, transparent)",
  "--d-head-z": "40",
  "--d-head-pad": "clamp(1.3rem, 3.2vw, 3rem)",
  "--d-head-side": "max(2.6rem, 8vw)",
  "--d-head-max": "none",
  "--d-nav": "var(--c-ink)",
  "--d-mono": "var(--c-highlight)",
  "--d-dark-label": "var(--c-light-text)",
  "--d-scene-show": "block",
  "--d-scene-art": ["side-left", "side-right", "middle"].map((part) => `url("/looks/${id}/${part}.webp")`).join(", "),
  "--d-scene-o": opacity,
  "--d-scene-mid": id === "noir" ? ".3" : ".222", // the centrepiece's height as a share of the sides'
  "--d-scene-band": "color-mix(in srgb, var(--c-surface) 50%, transparent)",
});

export type Direction = {
  label: string;
  /** One sentence for the picker. */
  about: string;
  /** The ready-made palette that suits it (the studio can still choose any colours). */
  preset?: string;
  /** How the guest enters the site after the password page. */
  opening: "envelope" | "wave" | "band" | "split" | "rise" | "arch" | "curtain" | "stamp" | "ribbon" | "drapes" | "doors";
  /** Show the couple's monogram in a crest on the entry and home pages. */
  crest?: boolean;
  /** CSS variables this direction sets. Anything it leaves out keeps the Classic default. */
  vars: Record<string, string>;
};

export const DIRECTIONS = {
  classic: {
    label: "Classic Envelope",
    about: "Formal and traditional: an ivory salon with silk swags, candlelight and merlot roses. Centered layout, square corners and a small diamond divider. Opens with a wax-sealed envelope.",
    opening: "envelope",
    vars: { ...lookArt("classic") },
  },
  coastal: {
    label: "Coastal Destination",
    about: "Airy and light, for beach and destination weddings: a linen-draped arbour with orchids, coral and pearl shells, soft rounded corners and a wave divider. Opens as the tide draws back.",
    preset: "seaGlass",
    opening: "wave",
    vars: {
      ...lookArt("coastal"),
      "--d-radius": "10px",
      "--d-btn-radius": "999px",
      "--d-pic-radius": "10px",
      "--d-card-top": "1px solid var(--c-line)",
      "--d-shadow": "0 8px 26px color-mix(in srgb, var(--c-primary) 12%, transparent)",
      "--d-track": ".8",
      "--d-h-track": ".03em",
      "--d-line-h": "10px",
      "--d-line-mask": wave(10, 7, 26),
      "--d-mark-size": "7px",
      "--d-mark-radius": "50%",
      "--d-mark-rotate": "0deg",
      // Dark panels follow the main colour (deep teal), not the coral highlight.
      "--c-dark": "color-mix(in srgb, var(--c-primary) 78%, black)",
    },
  },
  crest: {
    label: "Royal Crest",
    about: "For formal ceremonies, church and traditional weddings: a cathedral arch with navy banners, lilies and gold laurel, the couple's monogram in a crest, double gold borders and classic capitals. The crest is pressed in gold and the cover opens like a book.",
    preset: "royalNavy",
    opening: "stamp",
    crest: true,
    vars: {
      ...lookArt("crest"),
      "--d-h-case": "uppercase",
      "--d-h-track": ".06em",
      "--d-h-scale": ".85",
      "--d-track": ".95",
      "--d-card-top": "3px double var(--c-accent)",
      "--d-line-h": "5px",
      "--d-line-bg": "linear-gradient(var(--c-accent), var(--c-accent)) top / 100% 1px no-repeat, linear-gradient(var(--c-accent), var(--c-accent)) bottom / 100% 1px no-repeat",
      "--d-mark-size": "9px",
      "--d-mark-shadow": "15px 0 0 -3px var(--c-accent), -15px 0 0 -3px var(--c-accent)",
      "--c-dark": "color-mix(in srgb, var(--c-primary) 65%, black)",
    },
  },
  noir: {
    label: "Black-Tie Noir",
    about: "For evening, formal and luxury weddings: a 1920s ballroom after dark with crystal sconces and a champagne tower, gold hairlines, capital letters and double-line frames. Opens with black and gold lift doors.",
    preset: "noirGold",
    opening: "curtain",
    vars: {
      ...lookArt("noir", ".5"),
      "--d-h-case": "uppercase",
      "--d-h-track": ".08em",
      "--d-h-scale": ".8",
      "--d-track": "1.15",
      "--d-card-top": "3px double var(--c-accent)",
      "--d-line-h": "5px",
      "--d-line-bg": "linear-gradient(var(--c-accent), var(--c-accent)) top / 100% 1px no-repeat, linear-gradient(var(--c-accent), var(--c-accent)) bottom / 100% 1px no-repeat",
      "--d-mark-size": "9px",
      "--d-card": "#1b1814",
      "--d-dark-bg": "var(--c-dark)",
      "--d-field-ink": "var(--c-ink)",
      "--d-scheme": "dark",
      // Admin pages: dark versions of the tints, status labels and warning colours.
      "--d-a-tint": "#23201a", "--d-a-tint-2": "#2d2920",
      "--d-a-danger": "#f09a92", "--d-a-good": "#93d0a4",
      "--d-a-warn-bg": "#33290f", "--d-a-warn-line": "#7a6428",
      "--d-a-pill": "#4a3d18", "--d-a-pill-yes": "#23422c", "--d-a-pill-no": "#4c252a", "--d-a-pill-off": "#39342b",
      "--d-a-ok-bg": "#17261b", "--d-a-bad-bg": "#2c1817",
      "--d-a-pick": "var(--c-accent)", "--d-a-sms": "#2c2c2e",
      "--c-on-dark": "var(--c-ink)",
      "--c-dark": "color-mix(in srgb, var(--c-bg) 60%, black)",
      "--c-light-text": "color-mix(in srgb, var(--c-ink) 85%, transparent)",
    },
  },
  boho: {
    label: "Boho Earth",
    about: "For desert, rustic and relaxed celebrations: a sunlit clay arch with pampas grass, macramé and candles, arch-shaped photo frames, wavy dividers and a soft paper grain. Opens with carved sunburst doors.",
    preset: "desertClay",
    opening: "arch",
    vars: {
      ...lookArt("boho"),
      "--d-radius": "14px",
      "--d-btn-radius": "14px",
      "--d-pic-radius": "999px 999px 14px 14px",
      "--d-card-top": "1px solid var(--c-line)",
      "--d-track": ".7",
      "--d-h-track": ".01em",
      "--d-line-h": "12px",
      "--d-line-mask": wave(12, 6, 34),
      "--d-mark-size": "8px",
      "--d-mark-radius": "50%",
      "--d-mark-rotate": "0deg",
      "--d-grain": grain(),
      "--c-dark": "color-mix(in srgb, var(--c-primary) 72%, black)",
    },
  },
  romantic: {
    label: "Romantic Script",
    about: "Soft, classic romance in blush and rose: tulle, pearl strands and garden roses, large script headings, pill buttons and rounded cards. Satin curtains draw aside to drifting petals.",
    preset: "roseBlush",
    opening: "rise",
    vars: {
      ...lookArt("romantic"),
      "--d-radius": "16px",
      "--d-btn-radius": "999px",
      "--d-pic-radius": "16px",
      "--d-card-top": "1px solid var(--c-line)",
      "--d-shadow": "0 10px 28px color-mix(in srgb, var(--c-primary) 16%, transparent)",
      "--d-track": ".55",
      "--d-h-font": "var(--font-script), cursive",
      "--d-h-track": "0",
      "--d-h-scale": "1.25",
      "--d-h2-scale": "1.3",
      "--d-mark-size": "10px",
      "--d-mark-radius": "50%",
      "--d-mark-rotate": "0deg",
      "--d-mark-shadow": "7px 0 0 -3px var(--c-accent), -7px 0 0 -3px var(--c-accent), 0 7px 0 -3px var(--c-accent), 0 -7px 0 -3px var(--c-accent)",
      "--c-dark": "color-mix(in srgb, var(--c-primary) 70%, black)",
    },
  },
  garden: {
    label: "Garden Botanical",
    about: "For outdoor, garden and spring weddings: a misty glasshouse with wisteria, foxgloves and ferns, arch-shaped photo frames, a leaf divider and italic headings. Opens with the glasshouse doors.",
    preset: "gardenSage",
    opening: "split",
    vars: {
      ...lookArt("garden"),
      "--d-radius": "18px",
      "--d-btn-radius": "999px",
      "--d-pic-radius": "999px 999px 16px 16px",
      "--d-card-top": "1px solid var(--c-line)",
      "--d-shadow": "0 6px 20px color-mix(in srgb, var(--c-primary) 10%, transparent)",
      "--d-track": ".6",
      "--d-h-track": ".01em",
      "--d-h-style": "italic",
      "--d-mark-size": "11px",
      "--d-mark-radius": "0 100% 0 100%",
      "--d-mark-rotate": "-20deg",
      "--c-dark": "color-mix(in srgb, var(--c-primary) 72%, black)",
    },
  },
  heritage: {
    label: "Heritage Pattern",
    about: "For cultural and multi-day weddings: handwoven cloth, carved wood, brass and coral beads, with a woven-style pattern band, deep jewel colours and strong capitals. The cloth sweeps up to open. A tile of the couple's own motif can replace the pattern and the opening cloth.",
    preset: "jewelGold",
    opening: "band",
    vars: {
      ...lookArt("heritage"),
      "--d-h-case": "uppercase",
      "--d-h-track": ".06em",
      "--d-h-scale": ".84",
      "--d-track": ".7",
      "--d-card-top": "2px solid var(--c-highlight)",
      "--d-band-display": "block",
      "--d-band-h": "14px",
      "--d-band-bg": "var(--d-pattern)",
      "--d-line-h": "10px",
      "--d-line-bg": "var(--d-pattern)",
      "--d-mark-size": "10px",
      "--d-pattern": "repeating-linear-gradient(135deg, var(--c-highlight) 0 6px, var(--c-accent) 6px 12px, var(--c-primary) 12px 18px)",
    },
  },
  royalBurgundy: {
    label: "Royal Burgundy & Gold",
    about: "For grand, formal weddings: a burgundy envelope tied with a gold ribbon. The seal cracks, the ribbon falls away and the envelope opens in a burst of light onto an illustrated palace. Roman capitals, double gold lines and rounded buttons throughout.",
    preset: "royalBurgundy",
    opening: "ribbon",
    vars: {
      ...palaceArt("burgundy"),
      "--d-h-case": "uppercase",
      "--d-h-track": ".05em",
      "--d-h-scale": ".82",
      "--d-h2-scale": ".9",
      "--d-track": ".8",
      "--d-btn-radius": "999px",
      "--d-card-top": "3px double var(--c-accent)",
      "--d-shadow": "0 10px 28px color-mix(in srgb, var(--c-primary) 14%, transparent)",
      "--d-line-h": "5px",
      "--d-line-bg": "linear-gradient(var(--c-accent), var(--c-accent)) top / 100% 1px no-repeat, linear-gradient(var(--c-accent), var(--c-accent)) bottom / 100% 1px no-repeat",
      "--d-radius": "6px",
      "--d-pic-radius": "6px",
      "--d-mark-size": "9px",
      "--d-mark-shadow": "11px -11px 0 -3px var(--c-accent), -11px 11px 0 -3px var(--c-accent)",
      "--c-dark": "color-mix(in srgb, var(--c-primary) 68%, black)",
    },
  },
  royalPurple: {
    label: "Royal Purple & Gold",
    about: "For regal evening weddings: purple curtains held by a gold rosette part onto an illustrated palace. Arch-shaped photo frames, Roman capitals and double gold lines throughout.",
    preset: "royalPurple",
    opening: "drapes",
    vars: {
      ...palaceArt("purple"),
      "--d-h-case": "uppercase",
      "--d-h-track": ".05em",
      "--d-h-scale": ".82",
      "--d-h2-scale": ".9",
      "--d-track": ".8",
      "--d-btn-radius": "999px",
      "--d-card-top": "3px double var(--c-accent)",
      "--d-shadow": "0 10px 28px color-mix(in srgb, var(--c-primary) 14%, transparent)",
      "--d-line-h": "5px",
      "--d-line-bg": "linear-gradient(var(--c-accent), var(--c-accent)) top / 100% 1px no-repeat, linear-gradient(var(--c-accent), var(--c-accent)) bottom / 100% 1px no-repeat",
      "--d-radius": "10px",
      "--d-pic-radius": "999px 999px 10px 10px",
      "--d-mark-size": "9px",
      "--d-mark-radius": "50%",
      "--d-mark-rotate": "0deg",
      "--d-mark-shadow": "13px 0 0 -2px var(--c-accent), -13px 0 0 -2px var(--c-accent)",
      "--c-dark": "color-mix(in srgb, var(--c-primary) 68%, black)",
    },
  },
  royalEmerald: {
    label: "Royal Emerald & Gold",
    about: "For stately garden and estate weddings: green and gold double doors, closed with a gold wax seal, swing open onto an illustrated palace. Leaf dividers, Roman capitals and double gold lines throughout.",
    preset: "royalEmerald",
    opening: "doors",
    vars: {
      ...palaceArt("emerald"),
      "--d-h-case": "uppercase",
      "--d-h-track": ".05em",
      "--d-h-scale": ".82",
      "--d-h2-scale": ".9",
      "--d-track": ".8",
      "--d-btn-radius": "999px",
      "--d-card-top": "3px double var(--c-accent)",
      "--d-shadow": "0 10px 28px color-mix(in srgb, var(--c-primary) 14%, transparent)",
      "--d-line-h": "5px",
      "--d-line-bg": "linear-gradient(var(--c-accent), var(--c-accent)) top / 100% 1px no-repeat, linear-gradient(var(--c-accent), var(--c-accent)) bottom / 100% 1px no-repeat",
      "--d-radius": "14px",
      "--d-pic-radius": "14px",
      "--d-mark-size": "11px",
      "--d-mark-radius": "0 100% 0 100%",
      "--d-mark-rotate": "-20deg",
      "--c-dark": "color-mix(in srgb, var(--c-primary) 68%, black)",
    },
  },
} as const satisfies Record<string, Direction>;

export type DirectionId = keyof typeof DIRECTIONS;
export const DIRECTION_IDS = Object.keys(DIRECTIONS) as DirectionId[];
export const DEFAULT_DIRECTION: DirectionId = "classic";

export const cleanDirection = (v: unknown, fallback: DirectionId = DEFAULT_DIRECTION): DirectionId =>
  typeof v === "string" && (DIRECTION_IDS as string[]).includes(v) ? (v as DirectionId) : fallback;

/**
 * The CSS variables to write for a direction.
 * `pattern` is the URL of the couple's own motif tile (Heritage only): it replaces the built-in pattern.
 */
export function directionVars(id: DirectionId | undefined, pattern = ""): Record<string, string> {
  const vars = { ...(DIRECTIONS[cleanDirection(id)].vars as Record<string, string>) };
  if (pattern && "--d-pattern" in vars) {
    vars["--d-pattern"] = `url("${pattern}") repeat-x left center / auto 100%`;
    vars["--d-cloth"] = `url("${pattern}") repeat center / auto 22%`;
    vars["--d-cloth-disc"] = "radial-gradient(circle, #f1d489, #b8872c 68%, #7d5614 70%, #c9973a)";
  }
  return vars;
}

/** Whether a direction shows the couple's crest. */
export const hasCrest = (id: DirectionId | undefined): boolean => !!(DIRECTIONS[cleanDirection(id)] as Direction).crest;
