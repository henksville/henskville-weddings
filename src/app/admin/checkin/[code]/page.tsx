import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { currentAdmin } from "@/lib/auth";
import { requireFeature } from "@/lib/features";
import { currentEvent, doorView, partyOfCode } from "@/lib/checkin-db";
import { checkInPeople, chooseEvent } from "../actions";

export const metadata = { title: "Check-in" };

type SP = Promise<Record<string, string | string[] | undefined>>;
type Props = { params: Promise<{ code: string }>; searchParams: SP };

/** What a staff member's phone opens when they scan a guest's QR code at the door. */
export default function ScanPage({ params, searchParams }: Props) {
  return (
    <main className="a-wide">
      <Suspense fallback={<p className="a-note">Loading…</p>}>
        <Scan params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Scan({ params, searchParams }: Props) {
  await connection();
  requireFeature("checkin");
  const { code } = await params;
  const me = await currentAdmin("full");
  if (!me) {
    return (
      <section className="a-panel ck-center">
        <h1>Staff only</h1>
        <p>This is a wedding entry pass. Only the couple&rsquo;s team can check guests in.</p>
        <Link className="a-btn" href={`/admin/checkin/signin?next=${encodeURIComponent(`/admin/checkin/${code}`)}`}>Staff sign in</Link>
      </section>
    );
  }
  const found = await partyOfCode(code);
  if (!found) {
    return (
      <section className="a-panel ck-bad ck-center">
        <h1>Not a valid pass</h1>
        <p>This code isn&rsquo;t one of this wedding&rsquo;s entry passes. Look the guest up by name instead.</p>
        <Link className="a-btn" href="/admin/checkin">Find by name</Link>
      </section>
    );
  }
  const { event } = await currentEvent();
  const v = await doorView(found.partyId, found.current, event?.id ?? null);
  if (!v || !v.event || !v.verdict) return <p className="a-warn">There are no events on this site yet (Site content › events).</p>;
  const done = Number((await searchParams).done ?? "NaN");
  const { verdict } = v;
  // Straight after checking people in, "everyone is already in" is the expected result, not a warning.
  const justIn = done > 0 && verdict.warnings.every((w) => w.kind === "allIn");
  const good = verdict.ok || justIn;
  return (
    <>
      <form action={chooseEvent} className="ck-event">
        <input type="hidden" name="back" value={`/admin/checkin/${code}`} />
        <label>Checking in: <select name="event" defaultValue={v.event.id}>{v.events.map((e) => <option key={e.id} value={e.id}>{e.title}{e.date ? ` · ${e.date}` : ""}</option>)}</select></label>
        <button className="a-link">Switch</button>
      </form>
      <section className={`a-panel ck-card ${good ? "ck-ok" : "ck-bad"}`}>
        <p className="ck-big">{justIn ? "Checked in. Welcome!" : verdict.ok ? "Invited" : "Check before letting in"}</p>
        <h1>{v.party.label}</h1>
        {!justIn && verdict.warnings.map((w) => <p key={w.kind} className="ck-warn">{w.text}</p>)}
        {Number.isFinite(done) && <p className="a-ok" role="status">{done ? `Checked in ${done} ${done === 1 ? "person" : "people"}.` : "Nobody new was checked in."}</p>}
        <form action={checkInPeople}>
          <input type="hidden" name="code" value={code} />
          <input type="hidden" name="event" value={v.event.id} />
          <ul className="ck-people">
            {verdict.people.map((p) => (
              <li key={p.id} className={p.inAt ? "in" : ""}>
                <label><input type="checkbox" name="member" value={p.id} defaultChecked={!p.inAt && verdict.ok} disabled={!!p.inAt} /> {p.name}</label>
                {p.inAt && <span className="a-note">in at {p.inAt}{p.inBy ? ` · ${p.inBy}` : ""}</span>}
              </li>
            ))}
          </ul>
          {v.party.guest_note && <p className="a-note">Their note: &ldquo;{v.party.guest_note}&rdquo;</p>}
          {verdict.waiting > 0 && <button className="a-btn">Check in{verdict.ok ? "" : " anyway"}</button>}
        </form>
      </section>
      <p><Link href="/admin/checkin">&larr; Door dashboard</Link></p>
    </>
  );
}
