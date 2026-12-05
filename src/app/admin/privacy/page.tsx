import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { accessEndsAt } from "@/lib/guests";
import { dataCounts, getRetention } from "@/lib/retention";
import { dateText, ERASE_KEEPS, ERASE_REMOVES, eraseDueMs, retentionPhase } from "@/lib/retention-core";
import { AdminNav } from "../nav";
import { EraseForm, RetentionForm } from "./forms";

export const metadata = { title: "Data & privacy" };

export default function PrivacyAdminPage() {
  return (
    <main className="a-wide">
      <AdminNav active="privacy" />
      <h1>Data &amp; privacy</h1>
      <p className="a-note">Your guests trust you with their names, addresses, phone numbers and emails. Keep them only as long as you need them. Here you can download a copy, set a rule to erase guest data after the wedding, or erase it now.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Body /></Suspense>
    </main>
  );
}

async function Body() {
  await connection();
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (me.role !== "owner") return <p className="a-warn">Only the owner can see this page.</p>;
  const [st, held, endsAt] = await Promise.all([getRetention(), dataCounts(), accessEndsAt()]);
  const ends = endsAt.getTime();
  const due = eraseDueMs(ends, st.days);
  const phase = retentionPhase(Date.now(), ends, st);
  const status = {
    off: "Automatic erase is off. Nothing is erased unless you do it.",
    done: "Guest data has been erased.",
    early: `Guest data will be erased automatically on ${dateText(due)}. You will get an email 30 days before.`,
    notice_due: "You will get an email about the erase very soon.",
    notified: `You have been emailed. Guest data will be erased automatically on ${dateText(due)}.`,
    erase_due: "Guest data is being erased.",
  }[phase];

  return (
    <>
      <section className="a-panel">
        <h2>What is held now</h2>
        <div className="a-kpis">
          <div className="a-kpi"><b>{held.parties}</b><span>Guest parties</span></div>
          <div className="a-kpi"><b>{held.people}</b><span>People</span></div>
          <div className="a-kpi"><b>{held.messages}</b><span>Messages in history</span></div>
          <div className="a-kpi"><b>{held.photos}</b><span>Shared photos and videos</span></div>
        </div>
        <p className="a-note">Guest access ends on {dateText(ends)} (set in Settings). Anything you want to keep, download it before an erase.</p>
        <div className="a-row-actions"><a className="a-btn ghost" href="/admin/privacy/export">Download all guest data (.json)</a></div>
        <p className="a-note">The file has every party, person, reply, message record, gift, check-in and photo record. It does not include passwords.</p>
      </section>

      <section className="a-panel">
        <h2>Erase after the wedding</h2>
        <p className="a-note"><b>{status}</b></p>
        <RetentionForm auto={st.auto} days={st.days} />
        <h3>What an erase removes</h3>
        <ul>{ERASE_REMOVES.map((l) => <li key={l}>{l}</li>)}</ul>
        <h3>What stays</h3>
        <ul>{ERASE_KEEPS.map((l) => <li key={l}>{l}</li>)}</ul>
      </section>

      <section className="a-panel">
        <h2>Erase guest data now</h2>
        <p className="a-warn">This cannot be undone. Download a copy first.</p>
        <EraseForm />
      </section>
    </>
  );
}
