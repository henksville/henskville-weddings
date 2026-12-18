import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { can, currentAdmin } from "@/lib/auth";
import { q } from "@/lib/db";
import { lastFirstLabel } from "@/lib/guestcore";
import { clampPage, clampPerPage, PER_PAGE_OPTIONS } from "../../pager-utils";
import { Pager } from "../../pager";
import { AdminNav } from "../../nav";
import { STATUS, when } from "../shared";

export const metadata = { title: "Message Activity" };

type SP = { page?: string; perPage?: string };

type MessageRow = {
  id: string; label: string | null; people: { title?: string; first: string; last: string }[] | null; subject: string | null;
  channel: string; kind: string; created_by: string | null; status: string; to_addr: string | null; error: string | null;
  created_at: string; sent_at: string | null;
};

export default function MessageActivityPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <main className="a-wide">
      <AdminNav active="messages" />
      <h1>Message Activity</h1>
      <p className="a-note">Invitations, reminders, updates and entry passes sent by email or text.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Body searchParams={searchParams} /></Suspense>
    </main>
  );
}

async function Body({ searchParams }: { searchParams: Promise<SP> }) {
  await connection();
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (!can.viewAudit(me.role)) return <p className="a-warn">Only owners and admins can see message activity.</p>;
  const sp = await searchParams;

  const perPage = clampPerPage(sp.perPage);
  const total = (await q<{ n: number }>("SELECT count(*)::int AS n FROM messages"))[0]?.n ?? 0;
  const page = clampPage(sp.page, Math.ceil(total / perPage));
  const history = await q<MessageRow>(
    `SELECT m.id, p.label, (SELECT subject FROM updates WHERE id=m.update_id) AS subject,
            (SELECT json_agg(json_build_object('title', title, 'first', first_name, 'last', last_name) ORDER BY position) FROM party_members WHERE party_id=p.id) AS people,
            m.channel, m.kind, m.created_by, m.status, m.to_addr, m.error, m.created_at, m.sent_at
       FROM messages m LEFT JOIN parties p ON p.id=m.party_id ORDER BY m.created_at DESC LIMIT $1 OFFSET $2`,
    [perPage, (page - 1) * perPage],
  );

  // Isolated to this page, so unlike the old combined page there's no other table's paging to preserve.
  const link = (patch: { page?: number | ""; perPage?: number }) => {
    const p = patch.perPage !== undefined ? patch.perPage : perPage;
    const pg = patch.page !== undefined ? patch.page : page;
    const u = new URLSearchParams();
    if (p !== 25) u.set("perPage", String(p));
    if (pg !== "" && Number(pg) > 1) u.set("page", String(pg));
    return `/admin/notifications/messages${u.size ? "?" + u : ""}`;
  };
  const pages = Math.max(1, Math.ceil(total / perPage));
  const perPageHrefs = Object.fromEntries(PER_PAGE_OPTIONS.map((n) => [n, link({ perPage: n, page: "" })]));
  const pageHrefs = Array.from({ length: pages }, (_, i) => link({ page: i + 1 }));

  return (
    <section className="a-panel">
      <Pager page={page} perPage={perPage} total={total} perPageHrefs={perPageHrefs} pageHrefs={pageHrefs} />
      <div className="a-table-wrap">
        <table className="a-table">
          <thead><tr><th>Guest</th><th>Type</th><th>Status</th><th>When</th><th>Details</th></tr></thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.id}>
                <td data-label="Guest">{h.people ? lastFirstLabel(h.people) : h.label ?? "Removed guest"}</td>
                <td data-label="Type">{h.kind === "invite" ? "Invitation" : h.kind === "reminder" ? (h.created_by === "automatic" ? "Automatic reminder" : "Reminder") : h.kind === "pass" ? "Entry pass (QR)" : h.kind === "passfinal" ? "Entry pass, 24 hours before" : `Update${h.subject ? `: ${h.subject}` : ""}`} by {h.channel === "sms" ? "text" : "email"}</td>
                <td data-label="Status"><span className={`a-pill m-${h.status}`}>{STATUS[h.status]}</span></td>
                <td data-label="When">{when(h.sent_at ?? h.created_at)}</td>
                <td data-label="Details" className="a-note">{h.error ?? h.to_addr ?? ""}</td>
              </tr>
            ))}
            {!history.length && <tr><td colSpan={5} className="a-note">Nothing sent yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
