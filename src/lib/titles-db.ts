import "server-only";
import { q } from "./db";
import { cleanTitle } from "./titles";

/** The admin-managed list of titles, in the order they were added. */
export async function getTitles(): Promise<string[]> {
  const rows = await q<{ title: string }>("SELECT title FROM name_titles ORDER BY position, created_at");
  return rows.map((r) => r.title);
}

/** Adds a title to the list if it is not there yet (any letter case). Returns the cleaned title, or "" if empty. */
export async function ensureTitle(raw: string): Promise<string> {
  const t = cleanTitle(raw);
  if (!t) return "";
  await q(`INSERT INTO name_titles (title, position)
           SELECT $1, coalesce((SELECT max(position) FROM name_titles), 0) + 1
           WHERE NOT EXISTS (SELECT 1 FROM name_titles WHERE lower(title) = lower($1))`, [t]);
  return t;
}
