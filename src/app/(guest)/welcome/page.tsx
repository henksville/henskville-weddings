import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentParty } from "@/lib/guests";
import { getSettings } from "@/lib/settings";
import { DIRECTIONS, cleanDirection } from "@/lib/directions";
import { Envelope } from "./envelope";

export const metadata = { title: "Your invitation" };

export default function WelcomePage() {
  return (
    <Suspense fallback={<div className="env-wrap" />}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  await connection();
  const party = await currentParty();
  if (!party) redirect("/");
  if (party.status === "pending") redirect("/rsvp");
  if (party.status === "declined") redirect("/with-love");
  const s = await getSettings();
  return <Envelope names={s.couple.names} monogram={s.couple.monogram} when={s.when} where={s.where} video={s.media.saveTheDate} opening={DIRECTIONS[cleanDirection(s.theme.direction)].opening} />;
}
