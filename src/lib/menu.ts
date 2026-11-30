// Reception menu: each client sets up their own courses and how many choices each guest makes.
// Pure and client-safe, so the RSVP form (browser), the server and the tests share one set of rules.

export type Course = { key: string; label: string; options: string[]; min: number; max: number };
export type MenuConfig = { enabled: boolean; title: string; courses: Course[] };
/** A guest's choices: course key -> chosen options. */
export type MenuChoice = Record<string, string[]>;

const course = (key: string, label: string, options: string[], min: number, max: number): Course => ({ key, label, options, min, max });

export const MENU_PRESETS: Record<string, { label: string; menu: MenuConfig }> = {
  plated3: {
    label: "Classic 3-course",
    menu: {
      enabled: true, title: "Reception menu",
      courses: [
        course("starter", "Starter", ["Garden salad", "Tomato bisque"], 1, 1),
        course("main", "Main course", ["Herb roasted chicken", "Braised short rib", "Wild mushroom risotto (vegetarian)"], 1, 1),
        course("dessert", "Dessert", ["Wedding cake", "Fruit tart"], 0, 1),
      ],
    },
  },
  nigerian: {
    label: "Nigerian plated",
    menu: {
      enabled: true, title: "Reception menu",
      courses: [
        course("app", "Appetizers", ["Beef samosas", "Puff puff"], 0, 2),
        course("main", "Main course", ["Party jollof rice", "Fried rice", "Efo riro & pounded yam", "Ofe onugbu & pounded yam"], 1, 1),
        course("pro", "Proteins", ["Goat meat", "Chicken", "Assorted meat", "Fish"], 2, 2),
        course("side", "Sides", ["Moi moi", "Fried plantain", "Plain efo riro"], 0, 3),
      ],
    },
  },
  none: { label: "No menu choice", menu: { enabled: false, title: "Reception menu", courses: [] } },
};

/** Words for the rule shown under each course: "Choose one", "Choose exactly two", "Choose up to three". */
export function courseRule(c: Course): string {
  const n = (k: number) => ["none", "one", "two", "three", "four", "five", "six"][k] ?? String(k);
  if (c.min === c.max) return c.min === 1 ? "Choose one" : `Choose exactly ${n(c.min)}`;
  if (c.min === 0) return c.max === 1 ? "Optional, choose one" : `Choose up to ${n(c.max)}`;
  return `Choose ${n(c.min)} to ${n(c.max)}`;
}

/** Returns an error message, or null when the choice follows the client's rules. */
export function menuError(menu: MenuConfig, m: MenuChoice): string | null {
  if (!menu.enabled) return null;
  if (!m || typeof m !== "object") return "Menu choice is incomplete.";
  for (const c of menu.courses) {
    const picked = m[c.key] ?? [];
    if (!Array.isArray(picked) || !picked.every((x) => c.options.includes(x)) || new Set(picked).size !== picked.length) {
      return `Please choose ${c.label.toLowerCase()} from the list.`;
    }
    if (picked.length < c.min || picked.length > c.max) return `${c.label}: ${courseRule(c).toLowerCase()}.`;
  }
  const extra = Object.keys(m).find((k) => !menu.courses.some((c) => c.key === k));
  if (extra) return "Menu choice is incomplete.";
  return null;
}

/** An empty choice to start the form with. */
export const emptyChoice = (menu: MenuConfig): MenuChoice => Object.fromEntries(menu.courses.map((c) => [c.key, []]));

/** A sample choice (first allowed options) for admin previews. */
export const sampleChoice = (menu: MenuConfig): MenuChoice =>
  Object.fromEntries(menu.courses.map((c) => [c.key, c.options.slice(0, Math.max(c.min, 1))]));

/** "Starter: Garden salad · Main course: Short rib" style lines for summaries. */
export const choiceLines = (menu: MenuConfig, m: MenuChoice | null | undefined): [string, string][] =>
  m ? menu.courses.map((c) => [c.label, (m[c.key] ?? []).join(", ") || "none"]) : [];

/** Checks and repairs a menu set up in the admin. Returns the cleaned menu or an error. */
export function cleanMenu(raw: unknown): { menu?: MenuConfig; error?: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const courses: Course[] = [];
  const keys = new Set<string>();
  for (const x of Array.isArray(r.courses) ? r.courses.slice(0, 8) : []) {
    const c = (x ?? {}) as Record<string, unknown>;
    const label = str(c.label, 60);
    if (!label) return { error: "Every course needs a name." };
    let key = str(c.key, 30).toLowerCase().replace(/[^a-z0-9]/g, "") || label.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) || "course";
    while (keys.has(key)) key += "x";
    keys.add(key);
    const options = [...new Set((Array.isArray(c.options) ? c.options : []).map((o) => str(o, 80)).filter(Boolean))].slice(0, 20);
    if (!options.length) return { error: `${label} needs at least one option.` };
    const min = Math.max(0, Math.min(options.length, Math.floor(Number(c.min) || 0)));
    const max = Math.max(1, Math.min(options.length, Math.floor(Number(c.max) || 1)));
    if (min > max) return { error: `${label}: the least number of choices is more than the most.` };
    courses.push({ key, label, options, min, max });
  }
  const enabled = r.enabled === true && courses.length > 0;
  return { menu: { enabled, title: str(r.title, 60) || "Reception menu", courses } };
}
