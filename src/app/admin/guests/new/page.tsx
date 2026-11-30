import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { AdminNav } from "../../nav";
import { PartyForm } from "../forms";
import { getTitles } from "@/lib/titles-db";
import { guestOpts } from "@/lib/features";

export default function NewPartyPage() {
  return (
    <main className="a-wide">
      <AdminNav active="guests" />
      <Link className="a-link" href="/admin/guests">&larr; All guests</Link>
      <h1>Add a party</h1>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Gate /></Suspense>
    </main>
  );
}

async function Gate() {
  await connection();
  if (!(await currentAdmin("full"))) redirect("/admin/login");
  return <section className="a-panel"><PartyForm party={{ members: [] }} titles={await getTitles()} opts={await guestOpts()} /></section>;
}
