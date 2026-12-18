import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { can, currentAdmin, ROLE_LABEL, type Role } from "@/lib/auth";
import { q } from "@/lib/db";
import { clampPage, clampPerPage, PER_PAGE_OPTIONS } from "../../pager-utils";
import { Pager } from "../../pager";
import { AdminNav } from "../../nav";
import { ACTION_LABEL, when, type AuditRow } from "../shared";

export const metadata = { title: "Audit Activity" };

type SP = { page?: string; perPage?: string };

export default function AuditActivityPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <main className="a-wide">
      <AdminNav active="audit" />
      <h1>Audit Activity</h1>
      <p className="a-note">Every sign-in and change made in this admin.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Body searchParams={searchParams} /></Suspense>
    </main>
  );
}

async function Body({ searchParams }: { searchParams: Promise<SP> }) {
  await connection();
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (!can.viewAudit(me.role)) return <p className="a-warn">Only owners and admins can see the audit log.</p>;
  const sp = await searchParams;

  const perPage = clampPerPage(sp.perPage);
  const total = (await q<{ n: number }>("SELECT count(*)::int AS n FROM audit_log"))[0]?.n ?? 0;
  const page = clampPage(sp.page, Math.ceil(total / perPage));
  const audit = await q<AuditRow>(
    "SELECT id, admin_email, action, detail, ip, created_at FROM audit_log ORDER BY created_at DESC LIMIT $1 OFFSET $2",
    [perPage, (page - 1) * perPage],
  );

  // Isolated to this page, so unlike the old combined page there's no other table's paging to preserve.
  const link = (patch: { page?: number | ""; perPage?: number }) => {
    const p = patch.perPage !== undefined ? patch.perPage : perPage;
    const pg = patch.page !== undefined ? patch.page : page;
    const u = new URLSearchParams();
    if (p !== 25) u.set("perPage", String(p));
    if (pg !== "" && Number(pg) > 1) u.set("page", String(pg));
    return `/admin/notifications/audit${u.size ? "?" + u : ""}`;
  };
  const pages = Math.max(1, Math.ceil(total / perPage));
  const perPageHrefs = Object.fromEntries(PER_PAGE_OPTIONS.map((n) => [n, link({ perPage: n, page: "" })]));
  const pageHrefs = Array.from({ length: pages }, (_, i) => link({ page: i + 1 }));

  return (
    <section className="a-panel">
      <Pager page={page} perPage={perPage} total={total} perPageHrefs={perPageHrefs} pageHrefs={pageHrefs} />
      <div className="a-table-wrap">
        <table className="a-table">
          <thead><tr><th>When</th><th>Who</th><th>What</th><th>From</th></tr></thead>
          <tbody>
            {audit.map((l) => (
              <tr key={l.id}>
                <td data-label="When">{when(l.created_at)}</td>
                <td data-label="Who">{l.admin_email || "Unknown"}</td>
                <td data-label="What">{ACTION_LABEL[l.action] || l.action}{l.detail?.email ? `: ${l.detail.email}` : ""}{l.detail?.party ? `: ${l.detail.party}` : ""}{l.detail?.added !== undefined ? `: ${l.detail.added} added` : ""}{l.detail?.queued !== undefined ? `: ${l.detail.queued} ${l.detail.kind === "update" ? "update" : l.detail.kind}s by ${l.detail.channels}` : ""}{l.detail?.sections ? `: ${l.detail.sections}` : ""}{l.detail?.count !== undefined ? `: ${l.detail.count}` : ""}{l.detail?.to ? ` → ${ROLE_LABEL[l.detail.to as Role]}` : ""}</td>
                <td data-label="From">{l.ip}</td>
              </tr>
            ))}
            {!audit.length && <tr><td colSpan={4} className="a-note">Nothing yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
