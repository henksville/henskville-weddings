import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { one } from "@/lib/db";
import { currentAdmin } from "@/lib/auth";
import { membersOf, type Party } from "@/lib/guests";
import { getTitles } from "@/lib/titles-db";
import { lastFirstLabel } from "@/lib/guestcore";
import { AdminNav } from "../../nav";
import { DangerButtons, PartyForm, PasswordBox } from "../forms";
import { CardDownload, MailedButton } from "../../cards/forms";
import { DeadlineForm } from "../deadline";
import { daysBetween, fmtDue, pastDue, reminderDates, scheduleFor, todayCentral } from "@/lib/deadline";
import { TZ } from "@/lib/tz";
import { guestOpts } from "@/lib/features";
import { mealWindow } from "@/lib/meal-change";
import { getSettings } from "@/lib/settings";
import { choiceLines } from "@/lib/menu";
import { hasFeature } from "@/lib/plans";
import { can } from "@/lib/auth";
import { codeFor, eventsOfSite, timeOf } from "@/lib/checkin-db";
import { q as query } from "@/lib/db";
import { reissueEntryCode } from "../../checkin/actions";

export default function PartyPage({ params, searchParams }: PageProps<"/admin/guests/[id]">) {
  return (
    <main className="a-wide">
      <AdminNav active="guests" />
      <Link className="a-link" href="/admin/guests">&larr; All guests</Link>
      <Suspense fallback={<p className="a-note">Loading…</p>}>
        <Detail params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const STATUS: Record<string, string> = { pending: "Awaiting reply", attending: "Coming", declined: "Not coming" };
const when = (d: string | null) => d ? new Date(d).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";

async function Detail({ params, searchParams }: { params: PageProps<"/admin/guests/[id]">["params"]; searchParams: PageProps<"/admin/guests/[id]">["searchParams"] }) {
  await connection();
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const p = await one<Party>("SELECT * FROM parties WHERE id=$1", [id]);
  if (!p) notFound();
  const members = await membersOf(id);
  const titles = await getTitles();
  const sp = await searchParams;
  const opts = await guestOpts();
  const settings = await getSettings();
  const { menu } = settings;
  const mw = mealWindow(settings);

  return (
    <>
      <div className="a-bar">
        <div><h1>{lastFirstLabel(members.map((m) => ({ title: m.title, first: m.first_name, last: m.last_name }))) || p.label}</h1>
          <p className="a-note"><span className={`a-pill ${p.status}`}>{STATUS[p.status]}</span>{p.rsvp_at && <> &middot; replied {when(p.rsvp_at)}{p.rsvp_by ? ` by ${p.rsvp_by}` : ""}</>}</p></div>
        <DangerButtons id={id} status={p.status} canDelete={can.exportPasswords(me.role)} />
      </div>
      {sp.created === "1" && <p className="a-ok">Party added and a password created.</p>}

      <div className="a-cols">
        <section className="a-panel">
          <h2>Guest password</h2>
          <p className="a-note">Guests sign in with this. It goes on their invitation{opts.sms || opts.cards ? ` by email${opts.sms ? ", text" : ""}${opts.cards ? " and printed card" : ""}` : ""}.</p>
          <PasswordBox id={id} />
        </section>

        <section className="a-panel">
          <h2>Their reply</h2>
          {p.status === "pending" && (
            <>
              <p className="a-note">No reply yet.</p>
              {p.rsvp_due ? (
                pastDue(p.rsvp_due)
                  ? <p className="a-warn">Their reply-by date, {fmtDue(p.rsvp_due)}, has passed, so they can no longer reply on the website. Choose a new date below to let them reply.</p>
                  : <p>Reply by <b>{fmtDue(p.rsvp_due)}</b> ({daysBetween(todayCentral(), p.rsvp_due)} days left, {p.rsvp_window}-day invitation). Automatic reminders: {p.auto_reminders} of {scheduleFor(p.rsvp_window).length} so far{p.auto_reminders < scheduleFor(p.rsvp_window).length ? (reminderDates(p.rsvp_due, p.rsvp_window)[p.auto_reminders] <= todayCentral() ? ", the next one goes out today (9am to 7pm)" : `, next on ${fmtDue(reminderDates(p.rsvp_due, p.rsvp_window)[p.auto_reminders], "short")}`) : ""}.</p>
              ) : <p className="a-note">Their time to reply (60 or 30 days, chosen when you send it) starts when their invitation is sent.</p>}
              <DeadlineForm id={id} due={p.rsvp_due} />
            </>
          )}
          {p.status === "declined" && <p>They cannot attend.{p.guest_note && <><br /><i>&ldquo;{p.guest_note}&rdquo;</i></>}</p>}
          {p.status === "attending" && (
            <>
              {members.map((m) => (
                <div key={m.id} className="a-menu">
                  <b>{[m.title, m.first_name, m.last_name].filter(Boolean).join(" ")}</b>
                  {!menu.enabled ? null : m.menu ? (
                    <p>{choiceLines(menu, m.menu).map(([label, v]) => <span key={label}>{label}: {v}<br /></span>)}</p>
                  ) : <p className="a-note">No menu chosen.</p>}
                </div>
              ))}
              {menu.enabled && (p.meal_changed_at
                ? <p className="a-note">Meal change: used on {when(p.meal_changed_at)}. Their choices are final.</p>
                : mw.until ? <p className="a-note">Meal change: not used{mw.open ? ` (they can change once until ${mw.untilText})` : ` (closed ${mw.untilText})`}.</p>
                : <p className="a-note">Meal changes are off (Settings › Menu).</p>)}
              {p.guest_note && <p><i>Note: &ldquo;{p.guest_note}&rdquo;</i></p>}
            </>
          )}
        </section>
      </div>

      {opts.cards && <section className="a-panel">
        <h2>Printed invitation card</h2>
        <p className="a-note">
          {p.card_wanted === true ? <>They asked for a printed card{p.card_mailed_at ? <>, <b>mailed {when(p.card_mailed_at)}</b></> : ", not mailed yet"}.</>
            : p.card_wanted === false ? "They chose digital only, but you can still print one."
            : "Not asked yet. Guests choose when they reply; you can also set it under Details."}
        </p>
        {p.card_wanted && <p className="a-pre">{p.address || <span className="a-err">No mailing address yet. Add it under Details.</span>}</p>}
        <CardDownload id={id} />
        {p.card_wanted && <MailedButton ids={[id]} mailed={!!p.card_mailed_at} />}
      </section>}

      {hasFeature("checkin") && <EntryPassPanel id={id} status={p.status} />}

      {hasFeature("viewAsGuest") && <section className="a-panel">
        <h2>View as guest</h2>
        <p className="a-note">Opens the guest website in a new tab, exactly as this guest would see it. It is read-only: replies and gifts are not saved, and their real reply does not change. The preview ends after an hour or when you click Exit preview.</p>
        <div className="a-row-actions">
          {([["pending", "Not replied yet"], ["attending", "Coming"], ["declined", "Not coming"]] as const).map(([as, label]) => (
            // A route that sets a cookie, opened in a new tab, so a plain link rather than <Link>.
            <a key={as} href={`/admin/guests/${id}/preview?as=${as}`} target="_blank" rel="noopener" className={as === p.status ? "a-btn" : "a-btn ghost"}>
              {label}{as === p.status ? " (their real view)" : ""}</a>
          ))}
        </div>
      </section>}

      <section className="a-panel">
        <h2>Details</h2>
        <PartyForm party={{
          id, members: members.map((m) => ({ title: m.title, first: m.first_name, last: m.last_name })), email: p.email, phone: p.phone,
          address: p.address, relationship: p.relationship, admin_notes: p.admin_notes, sms_ok: p.sms_ok, sms_agreed: p.sms_agreed_at ? new Date(p.sms_agreed_at).toLocaleDateString("en-US", { timeZone: TZ, dateStyle: "medium" }) : "", ceremony: p.ceremony, card_wanted: p.card_wanted,
        }} titles={titles} opts={opts} />
      </section>
    </>
  );
}

/** QR check-in add-on: this party's pass, where they've been checked in, and re-issuing the code if it leaked. */
async function EntryPassPanel({ id, status }: { id: string; status: string }) {
  const c = await codeFor(id);
  const events = await eventsOfSite();
  const ins = await query<{ event_id: string; name: string; at: string; by_email: string | null }>(
    `SELECT c.event_id, trim(m.first_name || ' ' || m.last_name) AS name, c.checked_in_at::text AS at, c.by_email
       FROM checkins c JOIN party_members m ON m.id=c.member_id WHERE c.party_id=$1 ORDER BY c.checked_in_at`, [id]);
  return (
    <section className="a-panel">
      <h2>Entry pass</h2>
      <p className="a-note">{status === "attending" ? "They see this pass on Your reservation, and you can email it from Invitations (update)." : "Only guests who said yes see their pass."} Staff scan it at the door; it works once per event for each person.</p>
      {c && <p className="a-row-actions"><Link className="a-link" href={`/admin/checkin/${c.code}`}>Open their check-in page</Link></p>}
      {ins.length ? <ul className="ck-list">{ins.map((x, i) => <li key={i}>{x.name} · {events.find((e) => e.id === x.event_id)?.title ?? x.event_id} · {timeOf(x.at)}{x.by_email ? ` · ${x.by_email}` : ""}</li>)}</ul>
        : <p className="a-note">Not checked in anywhere yet.</p>}
      <form action={reissueEntryCode}><input type="hidden" name="id" value={id} />
        <button className="a-link danger">Issue a new code (the old QR stops working)</button></form>
    </section>
  );
}
