import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { lastFirstLabel } from "@/lib/guestcore";
import { cardRequests } from "@/lib/cards-data";
import { AdminNav } from "../nav";
import { CardDownload, CardTypeButton, GeneralDownload, MailedButton } from "./forms";
import { getSettings } from "@/lib/settings";
import { TZ } from "@/lib/tz";
import { requireFeature } from "@/lib/features";

export default function CardsPage() {
  return (
    <main className="a-wide">
      <AdminNav active="cards" />
      <h1>Printed invitations</h1>
      <p className="a-note">Guests who said yes to a printed card when they replied. Each card is 5 &times; 7 inches, portrait, with your colour photo fading into the card, the dates of the events that guest is invited to and your city; no times or venues. PDFs print sharp at any size; images are 1500 &times; 2100 pixels.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Body /></Suspense>
    </main>
  );
}

const when = (d: string) => new Date(d).toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" });

async function Body() {
  await connection();
  requireFeature("cards");
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  const rows = await cardRequests();
  const settings = await getSettings();
  const toMail = rows.filter((r) => !r.card_mailed_at);
  const generalToMail = toMail.filter((r) => r.card_general);
  const personalToMail = toMail.filter((r) => !r.card_general);
  const noAddress = rows.filter((r) => !r.address?.trim());

  return (
    <>
      <div className="a-kpis">
        <div className="a-kpi"><b>{rows.length}</b><span>Asked for a card</span></div>
        <div className="a-kpi"><b>{personalToMail.length}</b><span>Personalised to print</span></div>
        <div className="a-kpi"><b>{generalToMail.length}</b><span>General card to mail</span></div>
        <div className="a-kpi"><b>{rows.length - toMail.length}</b><span>Mailed</span></div>
        <div className="a-kpi"><b>{noAddress.length}</b><span>Missing an address</span></div>
      </div>

      <section className="a-panel">
        <h2>General card (no name on it)</h2>
        <p className="a-note">One card for anyone who asks, so you do not have to print a personalised one for everyone. It has the same design and the event dates but no guest name or password, and points to your website. Print a batch, then mail one to each guest marked &ldquo;General&rdquo; below, using the mailing list.</p>
        <GeneralDownload restrictedName={settings.restricted.enabled ? settings.restricted.name : undefined} />
        {generalToMail.length > 0 && <div className="a-row-actions" style={{ marginTop: ".8rem" }}>
          <MailedButton ids={generalToMail.map((r) => r.id)} mailed={false} label={`Mark ${generalToMail.length} general cards as mailed`} />
        </div>}
      </section>

      <section className="a-panel">
        <h2>Personalised cards</h2>
        <p className="a-note">One PDF with a page per guest, ready for a print shop or your own printer (print at actual size on 5 &times; 7 card stock). The mailing list is a spreadsheet for envelopes or address labels.</p>
        <CardDownload all />
        <p className="a-note">Guests on the general card are left out of this PDF.</p>
        <div className="a-row-actions" style={{ marginTop: ".8rem" }}>
          <a className="a-btn ghost" href="/admin/cards/mailing-list">Download mailing list (.csv)</a>
          {toMail.length > 0 && <MailedButton ids={toMail.map((r) => r.id)} mailed={false} label={`Mark all ${toMail.length} as mailed`} />}
        </div>
      </section>

      <section className="a-panel">
        <h2>Guests</h2>
        <div className="a-table-wrap">
          <table className="a-table">
            <thead><tr><th>Guest</th><th>Mail to</th><th>Events</th><th>Card</th><th>Type</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td data-label="Guest"><Link href={`/admin/guests/${r.id}`}>{lastFirstLabel(r.people ?? []) || r.label}</Link></td>
                  <td data-label="Mail to" className="a-pre">{r.address || <span className="a-err">No address yet</span>}</td>
                  <td data-label="Events">{r.ceremony ? "All events" : "All except restricted"}</td>
                  <td data-label="Card">{r.card_general ? "General" : <><a href={`/admin/cards/file?id=${r.id}&format=pdf`}>PDF</a> &middot; <a href={`/admin/cards/file?id=${r.id}&format=png`}>Image</a></>}</td>
                  <td data-label="Type"><CardTypeButton ids={[r.id]} general={!r.card_general} label={r.card_general ? "Make personalised" : "Use general"} /></td>
                  <td data-label="Status">{r.card_mailed_at
                    ? <><span className="a-pill attending">Mailed {when(r.card_mailed_at)}</span> <MailedButton ids={[r.id]} mailed label="Undo" /></>
                    : <MailedButton ids={[r.id]} mailed={false} />}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={6} className="a-note">No one has asked for a printed card yet. Guests choose this when they reply.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
