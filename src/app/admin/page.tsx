import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { can, currentAdmin, ROLE_LABEL, type Role } from "@/lib/auth";
import { logout } from "./actions";
import { SignOutButton } from "../sign-out";
import { AddAdminForm, AdminRowActions } from "./forms";
import { AdminNav } from "./nav";
import { TZ } from "@/lib/tz";
import { demoMode } from "@/lib/demo";

export default function AdminHome({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<main className="a-wide"><p className="a-note">Loading…</p></main>}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

type AdminRow = { id: string; email: string; name: string | null; role: Role; totp_enabled: boolean; last_login_at: string | null };

const when = (d: string | null) =>
  d ? new Date(d).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Never";

async function Dashboard({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  await connection();
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  const sp = await searchParams;
  const admins = can.manageAdmins(me.role)
    ? await q<AdminRow>("SELECT id, email, name, role, totp_enabled, last_login_at FROM admins WHERE NOT disabled ORDER BY role='platform', role='owner' DESC, created_at")
    : [];
  const rsvp = await q<{ status: string; people: number }>("SELECT p.status, count(m.id)::int AS people FROM parties p JOIN party_members m ON m.party_id=p.id GROUP BY p.status");
  const left = await q<{ n: number }>("SELECT count(*)::int AS n FROM admin_recovery_codes WHERE admin_id=$1 AND used_at IS NULL", [me.id]);

  return (
    <main className="a-wide">
      <AdminNav active="home" />
      <div className="a-bar">
        <div><h1>Welcome{me.name ? `, ${me.name}` : ""}</h1>
          <p className="a-note">Signed in as {me.email} &middot; {ROLE_LABEL[me.role]}</p></div>
        <div className="a-row-actions">
          <a className="a-link" href="/admin/recovery">Recovery codes</a>
          <SignOutButton action={logout} triggerClass="a-btn ghost" buttonClass="a-btn" message="You’ll need to sign in again, and anything you haven’t saved will be lost." />
        </div>
      </div>

      {(left[0]?.n ?? 0) === 0 && sp.recovery !== "1" && !demoMode() && (
        <p className="a-warn">You have no recovery codes. <a href="/admin/recovery">Create them now</a> so you can still sign in if you lose your phone.</p>
      )}

      {sp.recovery === "1" && (
        <p className="a-warn">You signed in with a recovery code. You have {left[0]?.n ?? 0} left. If you lost your phone, ask an Owner to reset your two-step sign-in so you can set up a new one.</p>
      )}

      <section className="a-panel">
        <h2>Replies so far</h2>
        <div className="a-kpis">
          {(["attending", "declined", "pending"] as const).map((k) => (
            <a key={k} href={`/admin/guests?status=${k}`} className="a-kpi"><b>{rsvp.find((r) => r.status === k)?.people ?? 0}</b>
              <span>{k === "attending" ? "Coming" : k === "declined" ? "Not coming" : "Awaiting reply"}</span></a>
          ))}
        </div>
        <p className="a-note"><Link href="/admin/guests">Open Guests &amp; RSVPs</Link> to import your list, see passwords and the menu tally. Invitations, site content, photos and gifts come next.</p>
      </section>

      {can.manageAdmins(me.role) && (
        <section className="a-panel">
          <h2>Admins</h2>
          <div className="a-table-wrap">
            <table className="a-table">
              <thead><tr><th>Person</th><th>Role</th><th>Two-step</th><th>Last sign-in</th><th></th></tr></thead>
              <tbody>
                {admins.map((a) => (
                  <tr key={a.id}>
                    <td data-label="Person"><b>{a.name || a.email}</b>{a.name && <><br /><small>{a.email}</small></>}{a.id === me.id && <small> (you)</small>}</td>
                    <td data-label="Role">{a.id === me.id || (a.role === "platform" && me.role !== "platform") ? ROLE_LABEL[a.role] : <AdminRowActions id={a.id} role={a.role} email={a.email} />}</td>
                    <td data-label="Two-step">{a.totp_enabled ? "On" : "Not set up yet"}</td>
                    <td data-label="Last sign-in">{when(a.last_login_at)}</td>
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>Add an admin</h3>
          <p className="a-note"><b>Owner:</b> everything, including gifts and admins. <b>Admin:</b> guests, RSVPs, invites, content and uploads. <b>Planner:</b> guests, RSVPs and content only.</p>
          <AddAdminForm />
        </section>
      )}

      {can.viewAudit(me.role) && (
        <p className="a-note"><Link href="/admin/notifications#audit">See the Audit Activity log</Link> in My notifications.</p>
      )}
    </main>
  );
}
