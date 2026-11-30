import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { one } from "@/lib/db";
import { can, currentAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { FEATURES, PACKAGES, featuresOf, packageOf, type Feature } from "@/lib/plans";
import { TZ } from "@/lib/tz";
import { AdminNav } from "../nav";
import { SettingsEditor } from "./editor";

export default function SettingsPage() {
  return (
    <main className="a-wide">
      <AdminNav active="settings" />
      <h1>Settings</h1>
      <p className="a-note">The facts about your wedding used across the website, invitations and printed cards.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Body /></Suspense>
    </main>
  );
}

async function Body() {
  await connection();
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (!can.editSettings(me.role)) return <p className="a-warn">Only Owners can change the settings.</p>;
  const [settings, chosen] = await Promise.all([
    getSettings(),
    one<{ n: number }>("SELECT count(*)::int AS n FROM party_members WHERE menu IS NOT NULL"),
  ]);
  const pkg = packageOf(), have = featuresOf();
  return (
    <>
      <section className="a-panel">
        <h2>Your package: {PACKAGES[pkg].label}</h2>
        <ul className="a-features">
          {(Object.keys(FEATURES) as Feature[]).map((f) => (
            <li key={f} className={have.has(f) ? "on" : ""}>{have.has(f) ? "✓" : "–"} {FEATURES[f]}</li>
          ))}
        </ul>
        <p className="a-note">Time zone: {TZ}. To add a feature, contact Henskville support.</p>
      </section>
      <SettingsEditor initial={settings} menuFeature={have.has("menu")} sharePage={have.has("uploads")} canTheme={can.editTheme(me.role)} menuLocked={(chosen?.n ?? 0) > 0 && !can.editTheme(me.role)} chosen={chosen?.n ?? 0} />
    </>
  );
}
