import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { can, currentAdmin } from "@/lib/auth";
import { lastFirstLabel, type MenuChoice } from "@/lib/guestcore";
import { AdminNav } from "../nav";
import { ImportForm, SelectAll } from "./forms";
import { TitleManager, TitleSelect } from "./titles";
import { getTitles } from "@/lib/titles-db";
import { setCeremony } from "./actions";
import { getSettings } from "@/lib/settings";
import { guestOpts } from "@/lib/features";
import { clampPage, clampPerPage, PER_PAGE_OPTIONS } from "../pager-utils";
import { Pager } from "../pager";

export default function GuestsPage({ searchParams }: PageProps<"/admin/guests">) {
  return (
    <main className="a-wide">
      <AdminNav active="guests" />
      <Suspense fallback={<p className="a-note">Loading…</p>}>
        <Guests searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type Row = { id: string; label: string; status: string; email: string | null; phone: string | null; size: number; rsvp_at: string | null; ceremony: boolean; people: { id: string; title?: string; first: string; last: string }[] | null };
const STATUS: Record<string, string> = { pending: "Awaiting reply", attending: "Coming", declined: "Not coming" };
const CONTACT_FILTERS: Record<string, { label: string; sql: string }> = {
  missing: { label: "Missing both email and phone", sql: "(p.email IS NULL AND p.phone IS NULL)" },
  "no-email": { label: "Missing email", sql: "p.email IS NULL" },
  "no-phone": { label: "Missing phone", sql: "p.phone IS NULL" },
  "has-email": { label: "Has email", sql: "p.email IS NOT NULL" },
  "has-phone": { label: "Has phone", sql: "p.phone IS NOT NULL" },
};

async function Guests({ searchParams }: { searchParams: PageProps<"/admin/guests">["searchParams"] }) {
  await connection();
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  const sp = await searchParams;
  const term = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" && STATUS[sp.status] ? sp.status : "";
  const contact = typeof sp.contact === "string" && CONTACT_FILTERS[sp.contact] ? sp.contact : "";
  const cer = sp.cer === "yes" || sp.cer === "no" ? sp.cer : "";
  const sort = sp.sort === "first" || sp.sort === "new" ? sp.sort : "last";
  const perPage = clampPerPage(sp.perPage);
  const order = sort === "new" ? "p.created_at DESC" : sort === "first"
    ? "lower((SELECT first_name FROM party_members WHERE party_id=p.id ORDER BY position LIMIT 1)), lower((SELECT last_name FROM party_members WHERE party_id=p.id ORDER BY position LIMIT 1))"
    : "lower((SELECT last_name FROM party_members WHERE party_id=p.id ORDER BY position LIMIT 1)), lower((SELECT first_name FROM party_members WHERE party_id=p.id ORDER BY position LIMIT 1))";

  const where: string[] = [], params: unknown[] = [];
  if (term) { params.push(`%${term}%`); where.push(`(p.label ILIKE $${params.length} OR p.email ILIKE $${params.length} OR p.phone ILIKE $${params.length})`); }
  if (status) { params.push(status); where.push(`p.status = $${params.length}`); }
  if (contact) where.push(CONTACT_FILTERS[contact].sql);
  if (cer) where.push(cer === "yes" ? "p.ceremony" : "NOT p.ceremony");
  const whereSql = where.length ? "WHERE " + where.join(" AND ") : "";
  const matching = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM parties p ${whereSql}`, params))[0]?.n ?? 0;
  const page = clampPage(sp.page, Math.ceil(matching / perPage));
  const limitIdx = params.length + 1, offsetIdx = params.length + 2;
  const rows = await q<Row>(
    `SELECT p.id, p.label, p.status, p.email, p.phone, p.rsvp_at, p.ceremony, count(m.id)::int AS size, (SELECT json_agg(json_build_object('id', id, 'title', title, 'first', first_name, 'last', last_name) ORDER BY position) FROM party_members WHERE party_id=p.id) AS people
       FROM parties p LEFT JOIN party_members m ON m.party_id = p.id
      ${whereSql}
      GROUP BY p.id ORDER BY ${order} LIMIT $${limitIdx} OFFSET $${offsetIdx}`, [...params, perPage, (page - 1) * perPage]);

  const stats = await q<{ status: string; parties: number; people: number }>(
    "SELECT p.status, count(DISTINCT p.id)::int AS parties, count(m.id)::int AS people FROM parties p LEFT JOIN party_members m ON m.party_id=p.id GROUP BY p.status");
  const s = (k: string) => stats.find((x) => x.status === k) ?? { parties: 0, people: 0 };
  const missing = (await q<{ n: number }>("SELECT count(*)::int AS n FROM parties WHERE email IS NULL AND phone IS NULL"))[0]?.n ?? 0;
  const cerStats = (await q<{ invited: number; confirmed: number; parties: number }>(
    `SELECT count(m.id)::int AS invited, count(m.id) FILTER (WHERE p.status='attending')::int AS confirmed, count(DISTINCT p.id)::int AS parties
       FROM parties p JOIN party_members m ON m.party_id=p.id WHERE p.ceremony AND p.status<>'declined'`))[0] ?? { invited: 0, confirmed: 0, parties: 0 };
  const titles = await getTitles();
  const settings = await getSettings();
  const opts = await guestOpts();
  const list = settings.restricted.enabled ? settings.restricted : null;
  const LIMIT = list?.limit || 0;
  const lname = (list?.name ?? "").toLowerCase();
  const total = stats.reduce((a, x) => ({ parties: a.parties + x.parties, people: a.people + x.people }), { parties: 0, people: 0 });

  const menus = await q<{ menu: MenuChoice }>("SELECT m.menu FROM party_members m JOIN parties p ON p.id=m.party_id WHERE p.status='attending' AND m.menu IS NOT NULL");
  const groups = settings.menu.courses.map((c) =>
    [c.label, c.options.map((item) => [item, menus.filter((x) => (x.menu?.[c.key] ?? []).includes(item)).length] as const)] as const);

  const link = (patch: Record<string, string>) => {
    const u = new URLSearchParams({ ...(term && { q: term }), ...(status && { status }), ...(contact && { contact }), ...(cer && { cer }), ...(sort !== "last" && { sort }), ...(perPage !== 25 && { perPage: String(perPage) }), ...patch });
    for (const [k, v] of [...u]) if (!v) u.delete(k);
    return `/admin/guests${u.size ? "?" + u : ""}`;
  };
  const pagerLink = (patch: { page?: number | ""; perPage?: number }) =>
    link({ ...(patch.page !== undefined && { page: String(patch.page) }), ...(patch.perPage !== undefined && { perPage: String(patch.perPage) }) });
  const pages = Math.max(1, Math.ceil(matching / perPage));
  const perPageHrefs = Object.fromEntries(PER_PAGE_OPTIONS.map((n) => [n, pagerLink({ perPage: n, page: "" })]));
  const pageHrefs = Array.from({ length: pages }, (_, i) => pagerLink({ page: i + 1 }));

  return (
    <>
      <div className="a-bar">
        <div><h1>Guests &amp; RSVPs</h1><p className="a-note">{total.parties} parties &middot; {total.people} people</p></div>
        <div className="a-row-actions">
          {/* A file download, not a page, so a plain link is correct here. */}
          {can.exportPasswords(me.role) && <a className="a-link" href="/admin/guests/export" download>Download list with passwords (CSV)</a>}
          <Link className="a-btn" href="/admin/guests/new">Add a party</Link>
        </div>
      </div>

      <div className="a-kpis">
        <Link href={link({ status: "attending" })} className="a-kpi"><b>{s("attending").people}</b><span>Coming ({s("attending").parties} {s("attending").parties === 1 ? "party" : "parties"})</span></Link>
        <Link href={link({ status: "declined" })} className="a-kpi"><b>{s("declined").people}</b><span>Not coming</span></Link>
        <Link href={link({ status: "pending" })} className="a-kpi"><b>{s("pending").people}</b><span>Awaiting reply</span></Link>
        <Link href={link({ contact: "missing" })} className="a-kpi"><b>{missing}</b><span>No email or phone</span></Link>
      </div>

      {list && <section className={`a-panel${LIMIT && cerStats.invited > LIMIT ? " a-over" : ""}`}>
        <h2>{list.name}</h2>
        {LIMIT > 0 && <div className="a-meter"><i style={{ width: `${Math.min(100, (cerStats.invited / LIMIT) * 100)}%` }} /></div>}
        <p className="a-note"><b>{cerStats.invited}</b>{LIMIT > 0 && <> of {LIMIT}</>} seats invited ({cerStats.parties} {cerStats.parties === 1 ? "party" : "parties"}) &middot; <b>{cerStats.confirmed}</b> confirmed coming.
          {LIMIT > 0 && cerStats.invited > LIMIT && <> <b className="a-err">That is {cerStats.invited - LIMIT} over your limit.</b></>}
          {" "}Everyone else is invited to the other events only, and never sees the {lname} details.</p>
        <div className="a-row-actions"><Link className="a-link" href={link({ cer: "yes" })}>Show guests invited to the {lname}</Link><Link className="a-link" href={link({ cer: "no" })}>Show guests not invited</Link></div>
      </section>}

      <section className="a-panel">
        <Pager page={page} perPage={perPage} total={matching} perPageHrefs={perPageHrefs} pageHrefs={pageHrefs} />
        <form className="a-inline a-form" action="/admin/guests">
          <div><label htmlFor="q">Search name, email or phone</label><input id="q" name="q" defaultValue={term} /></div>
          <div><label htmlFor="st">Status</label>
            <select id="st" name="status" defaultValue={status}>
              <option value="">Everyone</option><option value="pending">Awaiting reply</option><option value="attending">Coming</option><option value="declined">Not coming</option>
            </select></div>
          <div><label htmlFor="contact">Contact</label>
            <select id="contact" name="contact" defaultValue={contact}>
              <option value="">Everyone</option>
              {Object.entries(CONTACT_FILTERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select></div>
          {list && <div><label htmlFor="cer">{list.name}</label>
            <select id="cer" name="cer" defaultValue={cer}>
              <option value="">Everyone</option><option value="yes">Invited to the {lname}</option><option value="no">Not invited to the {lname}</option>
            </select></div>}
          <div><label htmlFor="sort">Sort by</label>
            <select id="sort" name="sort" defaultValue={sort}>
              <option value="last">Last name</option><option value="first">First name</option><option value="new">Recently added</option>
            </select></div>
          <button className="a-btn ghost">Apply</button>
          {(term || status || contact || cer) && <Link className="a-link" href="/admin/guests">Clear</Link>}
        </form>
        <form action={setCeremony} id="cerForm">
        {list && <div className="a-row-actions a-bulk">
          <SelectAll form="cerForm" />
          <button className="a-btn ghost" name="ceremony" value="1">Invite ticked guests to the {lname}</button>
          <button className="a-link danger" name="ceremony" value="0">Remove ticked guests from the {lname}</button>
        </div>}
        <div className="a-table-wrap">
          <table className="a-table">
            <thead><tr><th></th><th>Party (last name first)</th><th>Titles</th><th>Contact</th>{list && <th>{list.name}</th>}<th>Status</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><input type="checkbox" name="ids" value={r.id} aria-label={`Select ${r.label}`} /></td>
                  <td data-label="Party"><Link href={`/admin/guests/${r.id}`}><b>{lastFirstLabel(r.people ?? []) || r.label}</b></Link></td>
                  <td data-label="Titles"><div className="a-titles">{(r.people ?? []).map((m) => (
                    <TitleSelect key={m.id} memberId={m.id} name={m.first} value={m.title ?? ""} titles={titles} />
                  ))}</div></td>
                  <td data-label="Contact">{[r.email, r.phone].filter(Boolean).join(" · ") || <i className="a-note">Missing</i>}</td>
                  {list && <td data-label={list.name}>{r.ceremony ? "Invited" : <span className="a-note">No</span>}</td>}
                  <td data-label="Status"><span className={`a-pill ${r.status}`}>{STATUS[r.status]}</span></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={6} className="a-note">No guests {term || status || contact || cer ? "match this filter" : "yet. Import your spreadsheet below"}.</td></tr>}
            </tbody>
          </table>
        </div>
        </form>
      </section>

      <section className="a-panel">
        <h2>Titles</h2>
        <p className="a-note">These are the titles you can choose for each guest, in the list above and when editing a party. Add your own, for example Chief, Rev. or Prof. Removing a title from this list does not change guests who already have it.</p>
        <TitleManager titles={titles} />
      </section>

      {settings.menu.enabled && <section className="a-panel">
        <h2>{settings.menu.title} tally</h2>
        <p className="a-note">From {menus.length} confirmed guest{menus.length === 1 ? "" : "s"}. Share this with the caterer.</p>
        <div className="a-row-actions">
          <a className="a-btn ghost" href="/admin/guests/menu-pdf?kind=tally" download>Download tally (PDF)</a>
          <a className="a-btn ghost" href="/admin/guests/menu-pdf?kind=guests" download>Download guest meals (PDF)</a>
          <a className="a-link" href="/admin/guests/menu-pdf?kind=guests&view=1" target="_blank" rel="noopener">Open to print</a>
        </div>
        <div className="a-tally">
          {groups.map(([title, items]) => (
            <div key={title}><h3>{title}</h3><ul>{items.map(([n, c]) => <li key={n}><span>{n}</span><b>{c}</b></li>)}</ul></div>
          ))}
        </div>
      </section>}

      <section className="a-panel">
        <h2>Import guests</h2>
        <ImportForm opts={opts} />
      </section>
    </>
  );
}
