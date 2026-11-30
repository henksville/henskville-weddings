import "server-only";
import { cache } from "react";
import { q, one } from "./db";
import { withDefaults, type Settings } from "./settings-core";
import { hasFeature } from "./plans";

/** This client's settings, read once per request. */
export const getSettings = cache(async (): Promise<Settings> => {
  const row = await one<{ data: Partial<Settings> }>("SELECT data FROM site_content WHERE key='settings'");
  const s = withDefaults(row?.data);
  // Meal choice is a Signature feature: on Essential the menu is off everywhere (RSVP, totals, emails),
  // whatever is saved, so upgrading later brings the saved menu straight back.
  return hasFeature("menu") ? s : { ...s, menu: { ...s.menu, enabled: false } };
});

export async function saveSettings(s: Settings, by: string) {
  await q(
    `INSERT INTO site_content (key, data, updated_by, updated_at) VALUES ('settings', $1, $2, now())
     ON CONFLICT (key) DO UPDATE SET data=EXCLUDED.data, updated_by=EXCLUDED.updated_by, updated_at=now()`,
    [JSON.stringify(s), by],
  );
}

/** The site's own address, for links in emails and Stripe. */
export async function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  return `https://${(await getSettings()).domain}`;
}
