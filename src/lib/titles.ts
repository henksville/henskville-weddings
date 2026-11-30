// Client-safe name titles (used by the admin forms in the browser and by the server).

/** The everyday courtesy titles the list starts with. Admins can add their own (e.g. Chief, Nze) on the guest list page. */
export const DEFAULT_TITLES = ["Mr.", "Mrs.", "Miss", "Ms.", "Mx.", "Master", "Dr."];

export const cleanTitle = (t: unknown) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, 30);

/** "Dr. Adaeze", "Mrs. Ngozi", or just "Kemi" when there is no title. */
export const titled = (m: { first: string; title?: string | null }) => [cleanTitle(m.title), m.first].filter(Boolean).join(" ");

/** The dropdown choices: the managed list, plus the person's current title if it was since removed from the list. */
export const titleOptions = (titles: string[], current?: string | null) =>
  current && !titles.some((t) => t.toLowerCase() === current.toLowerCase()) ? [current, ...titles] : titles;
