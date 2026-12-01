import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentParty, firstNames } from "@/lib/guests";
import { getSettings } from "@/lib/settings";
import { emptyChoice } from "@/lib/menu";
import { mealWindow } from "@/lib/meal-change";
import { MealForm } from "./meal-form";

export const metadata = { title: "Change your meals" };

export default function MealsPage() {
  return (
    <main className="g-page">
      <Suspense fallback={<div className="g-card"><p className="g-small">Loading…</p></div>}>
        <Meals />
      </Suspense>
    </main>
  );
}

async function Meals() {
  await connection();
  const party = await currentParty();
  if (!party) redirect("/");
  if (party.status !== "attending") redirect(party.status === "pending" ? "/rsvp" : "/with-love");
  const s = await getSettings();
  const w = mealWindow(s);
  if (!w.open || party.meal_changed_at) redirect("/reservation");
  const people = party.members.map((m) => ({ name: `${m.first_name} ${m.last_name}`.trim(), first: firstNames([m]) }));
  return <MealForm people={people} current={party.members.map((m) => m.menu ?? emptyChoice(s.menu))} menu={s.menu} until={w.untilText} />;
}
