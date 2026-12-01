import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { requireFeature } from "@/lib/features";
import { codeOf, currentEvent, eventCounts, findParties, recentCheckins, timeOf } from "@/lib/checkin-db";
import { AdminNav } from "../nav";
import { chooseEvent, undoCheckIn } from "./actions";

export const metadata = { title: "Check-in" };

type SP = Promise<Record<string, string | string[] | undefined>>;

/** The door on the wedding day: which event this device is checking in, counts, find a guest by name, undo. */
export default function CheckinPage({ searchParams }: { searchParams: SP }) {
  return (
    <main className="a-wide">
      <AdminNav active="checkin" />
      <Suspense fallback={<p className="a-note">Loading…</p>}>
        <Door searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Door({ searchParams }: { searchParams: SP }) {
  await connection();
  requireFeature("checkin");
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/checkin/signin?next=/admin/checkin");
  const sp = await searchParams;
  const term = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const { events, event } = await currentEvent();
  if (!event) return <p className="a-warn">Add your events in Site content first; guests are checked in to each event.</p>;
  const [counts, recent, found] = await Promise.all([eventCounts(), recentCheckins(event.id), term ? findParties(term) : Promise.resolve([])]);
  return (
    <>
      <div className="a-bar"><div><h1>Check-in</h1>
        <p className="a-note">On the day, scan each guest&rsquo;s entry pass with this phone&rsquo;s camera: it opens their check-in page here. Stay signed in on this phone. Each pass works once per event for each person in the party.</p></div></div>
      {sp.bad === "1" && <p className="a-warn">That pass wasn&rsquo;t valid. Find the guest by name below.</p>}

      <form action={chooseEvent} className="a-panel ck-event">
        <label><b>Now checking in:</b> <select name="event" defaultValue={event.id}>{events.map((e) => <option key={e.id} value={e.id}>{e.title}{e.date ? ` · ${e.date}` : ""}</option>)}</select></label>
        <button className="a-btn ghost">Set for this phone</button>
      </form>

      <div className="a-kpis">
        {counts.map((c) => <div key={c.id} className={`a-kpi${c.id === event.id ? " on" : ""}`}><b>{c.inCount}</b><span>of {c.expected} in · {c.title}</span></div>)}
      </div>

      <section className="a-panel">
        <h2>Find a guest</h2>
        <p className="a-note">For guests without their pass. Type part of a name.</p>
        <form className="a-row-actions" action="/admin/checkin">
          <input name="q" defaultValue={term} placeholder="Name" aria-label="Guest name" style={{ maxWidth: 320 }} />
          <button className="a-btn ghost">Search</button>
        </form>
        {term && (found.length
          ? <ul className="ck-list">{found.map((p) => <li key={p.id}><Link href={`/admin/checkin/${codeOf(p.id, p.entry_version)}`}>{p.label}</Link> <span className="a-note">{p.status === "attending" ? "coming" : p.status === "declined" ? "not coming" : "no reply"}</span></li>)}</ul>
          : <p className="a-note">Nobody matches &ldquo;{term}&rdquo;.</p>)}
      </section>

      <section className="a-panel">
        <h2>Latest at {event.title}</h2>
        {recent.length ? (
          <ul className="ck-list">{recent.map((r) => (
            <li key={r.id}><b>{r.name}</b> <span className="a-note">{r.label} · {timeOf(r.checked_in_at)}{r.by_email ? ` · ${r.by_email}` : ""}</span>
              <form action={undoCheckIn} style={{ display: "inline" }}><input type="hidden" name="id" value={r.id} /><button className="a-link">Undo</button></form></li>
          ))}</ul>
        ) : <p className="a-note">Nobody checked in yet.</p>}
      </section>
    </>
  );
}
