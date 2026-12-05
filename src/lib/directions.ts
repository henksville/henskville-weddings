// Design directions: complete looks for the guest website. A direction sets the shape of buttons, cards and photo
// frames, the divider between sections, the spacing of capital labels and the weight of headings. It sits under the
// client's own colours, fonts and photos, which still apply on top. Pure and client-safe.
//
// Classic is today's design and uses the defaults in globals.css, so it needs no overrides. Every other direction is
// a short list of --d-* CSS variables that globals.css, guest.css and pages.css read.

/** An inline wave used as a divider mask (colour comes from the element, the shape from the mask). */
const wave = (h: number, amp: number, len: number) => {
  const m = h / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${len}" height="${h}" viewBox="0 0 ${len} ${h}"><path d="M0 ${m} Q${len / 4} ${m - amp} ${len / 2} ${m} T${len} ${m}" fill="none" stroke="black" stroke-width="1.4"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") repeat-x center / ${len}px ${h}px`;
};

export type Direction = {
  label: string;
  /** One sentence for the picker. */
  about: string;
  /** The ready-made palette that suits it (the studio can still choose any colours). */
  preset?: string;
  /** CSS variables this direction sets. Anything it leaves out keeps the Classic default. */
  vars: Record<string, string>;
};

export const DIRECTIONS = {
  classic: {
    label: "Classic Envelope",
    about: "Formal and traditional: centered layout, square corners, a small diamond divider and the wax-seal envelope.",
    vars: {},
  },
  coastal: {
    label: "Coastal Destination",
    about: "Airy and light, for beach and destination weddings: soft rounded corners, a wave divider and gentle shadows.",
    preset: "seaGlass",
    vars: {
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
} as const satisfies Record<string, Direction>;

export type DirectionId = keyof typeof DIRECTIONS;
export const DIRECTION_IDS = Object.keys(DIRECTIONS) as DirectionId[];
export const DEFAULT_DIRECTION: DirectionId = "classic";

export const cleanDirection = (v: unknown, fallback: DirectionId = DEFAULT_DIRECTION): DirectionId =>
  typeof v === "string" && (DIRECTION_IDS as string[]).includes(v) ? (v as DirectionId) : fallback;

/** The CSS variables to write for a direction. Classic writes none, so it looks exactly as it always has. */
export const directionVars = (id: DirectionId | undefined): Record<string, string> => ({ ...(DIRECTIONS[cleanDirection(id)].vars as Record<string, string>) });
