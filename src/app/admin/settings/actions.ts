"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one } from "@/lib/db";
import { audit, can, currentAdmin } from "@/lib/auth";
import { getSettings, saveSettings } from "@/lib/settings";
import { cleanSettings, type Settings } from "@/lib/settings-core";
import { hasFeature } from "@/lib/plans";
import { demoBlocked } from "@/lib/demo";

export async function saveSiteSettings(json: string): Promise<{ ok?: boolean; error?: string }> {
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (!can.editSettings(me.role)) return { error: "Only Owners can change the settings." };
  if (demoBlocked()) return { error: demoBlocked()! };
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { return { error: "Could not read the changes. Please reload and try again." }; }
  const prev = await getSettings();
  const r = cleanSettings(raw, prev, can.editTheme(me.role));
  if (r.error || !r.settings) return { error: r.error ?? "Could not save." };
  // Without the meal feature the menu tab is hidden; keep whatever menu was saved (getSettings turns it off).
  const saved = await one<{ data: Partial<Settings> }>("SELECT data FROM site_content WHERE key='settings'");
  const next: Settings = hasFeature("menu") ? r.settings : { ...r.settings, menu: saved?.data?.menu ?? r.settings.menu };

  // Once guests have chosen, changing the menu would leave their choices pointing at options that no longer exist.
  if (hasFeature("menu") && JSON.stringify(prev.menu) !== JSON.stringify(next.menu) && !can.editTheme(me.role)) {
    const chosen = await one<{ n: number }>("SELECT count(*)::int AS n FROM party_members WHERE menu IS NOT NULL");
    if (chosen?.n) return { error: `${chosen.n} guest${chosen.n === 1 ? " has" : "s have"} already chosen from the menu, so it is locked. Ask Henskville support if it must change.` };
  }

  await saveSettings(next, me.email);
  const changed = (Object.keys(next) as (keyof Settings)[]).filter((k) => JSON.stringify(prev[k]) !== JSON.stringify(next[k]));
  await audit(me, "settings.saved", { sections: changed.join(", ") || "none" });
  revalidatePath("/", "layout");
  return { ok: true };
}
