import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { can, currentAdmin, ROLE_LABEL, type Role } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { lastFirstLabel } from "@/lib/guestcore";
import { NOTICE_KINDS, NOTICE_LABEL, noticeRole, wantsNotice } from "@/lib/notify-core";
import { clampPage, clampPerPage, PER_PAGE_OPTIONS } from "../pager-utils";
import { Pager } from "../pager";
import { AdminNav } from "../nav";
import { TZ } from "@/lib/tz";
import { hasFeature } from "@/lib/plans";
import { demoMode } from "@/lib/demo";
import { saveNotifications } from "./actions";

export const metadata = { title: "My notifications" };

type SP = { saved?: string; auditPage?: string; auditPerPage?: string; msgPage?: string; msgPerPage?: string };

export default function NotificationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <main className="a-wide">
      <AdminNav active="notifications" />
      <h1>My notifications</h1>
      <p className="a-note">Emails to you when something happens on the website. This is only for you; other admins choose their own. You can turn any of them off.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Body searchParams={searchParams} /></Suspense>
    </main>
  );
}

const when = (d: string | null) =>
  d ? new Date(d).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
const STATUS: Record<string, string> = { queued: "Waiting", sending: "Sending", sent: "Sent", failed: "Failed", skipped: "Skipped", cancelled: "Cancelled" };

type AuditRow = { id: string; admin_email: string | null; action: string; detail: Record<string, string> | null; ip: string | null; created_at: string };
const ACTION_LABEL: Record<string, string> = {
  "login.success": "Signed in", "login.demo": "Signed in to the demo", "login.code_sent": "Requested a sign-in code", "login.code_ok": "Entered a correct email code",
  "login.code_wrong": "Entered a wrong email code", "login.mfa_wrong": "Entered a wrong two-step code",
  "login.unknown_email": "Sign-in attempt from an unknown email", "login.rate_limited": "Blocked: too many code requests",
  "mfa.enrolled": "Set up two-step sign-in", "mfa.recovery_codes_created": "Created recovery codes", logout: "Signed out", "admin.added": "Added an admin",
  "admin.removed": "Removed an admin", "admin.role_changed": "Changed a role", "admin.two_step_reset": "Reset someone's two-step sign-in",
  "guests.imported": "Imported guests", "guests.exported": "Downloaded the guest list with passwords", "guest.added": "Added a party",
  "guest.updated": "Edited a party", "guest.deleted": "Deleted a party", "guest.password_viewed": "Viewed a guest password",
  "guest.password_changed": "Changed a guest password", "guest.previewed": "Previewed the guest site", "guest.title_changed": "Changed a title", "titles.added": "Added a title to the list", "titles.removed": "Removed a title from the list", "guest.deadline_changed": "Changed a reply-by date", "reminders.auto_on": "Turned automatic reminders on", "reminders.auto_off": "Turned automatic reminders off", "guests.ceremony_added": "Invited guests to the ceremony", "guests.ceremony_removed": "Removed guests from the ceremony", "guest.rsvp_reset": "Reopened an RSVP",
  "content.saved": "Edited the site content", "settings.saved": "Edited the settings", "messages.queued": "Queued invitations", "messages.sent_now": "Sent the next batch",
  "messages.cancelled": "Cancelled waiting messages", "uploads.approved": "Approved guest photos", "uploads.hidden": "Hid guest photos", "uploads.review": "Moved photos back to review", "uploads.deleted": "Deleted a guest photo",
  "cards.downloaded": "Downloaded invitation cards", "cards.downloaded_pw": "Downloaded invitation cards with passwords", "cards.mailed": "Marked cards as mailed", "cards.unmailed": "Marked cards as not mailed", "cards.mailing_list": "Downloaded the card mailing list",
  "sending.hourly_rate": "Changed the sending rate", "sending.daily_cap": "Changed the daily email cap",
};

async function Body({ searchParams }: { searchParams: Promise<SP> }) {
  await connection();
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (!noticeRole(me.role)) return <p className="a-warn">Only owners and admins get notification emails.</p>;
  const sp = await searchParams;

  const row = await one<{ notify: { off?: boolean } | null }>("SELECT notify FROM admins WHERE id=$1", [me.id]);
  const off = row?.notify?.off === true;
  const on = (k: (typeof NOTICE_KINDS)[number]) => wantsNotice({ role: me.role, notify: { ...row?.notify, off: false } }, k);
  const saved = sp.saved === "1";

  // Preserves the other table's paging when only one changes; drops a param back to its default instead of writing it.
  const buildLink = (overrides: Record<string, string | undefined>) => {
    const cur: Record<string, string | undefined> = { auditPage: sp.auditPage, auditPerPage: sp.auditPerPage, msgPage: sp.msgPage, msgPerPage: sp.msgPerPage, ...overrides };
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(cur)) if (v) u.set(k, v);
    return `/admin/notifications${u.size ? "?" + u : ""}`;
  };

  const auditOn = can.viewAudit(me.role);
  const auditPerPage = clampPerPage(sp.auditPerPage);
  const auditTotal = auditOn ? (await q<{ n: number }>("SELECT count(*)::int AS n FROM audit_log"))[0]?.n ?? 0 : 0;
  const auditPage = clampPage(sp.auditPage, Math.ceil(auditTotal / auditPerPage));
  const audit = auditOn
    ? await q<AuditRow>("SELECT id, admin_email, action, detail, ip, created_at FROM audit_log ORDER BY created_at DESC LIMIT $1 OFFSET $2", [auditPerPage, (auditPage - 1) * auditPerPage])
    : [];
  const auditPagerLink = (patch: { page?: number | ""; perPage?: number }) =>
    buildLink({ auditPage: patch.page !== undefined ? String(patch.page) : undefined, auditPerPage: patch.perPage !== undefined ? String(patch.perPage) : undefined });
  const auditPages = Math.max(1, Math.ceil(auditTotal / auditPerPage));
  const auditPerPageHrefs = Object.fromEntries(PER_PAGE_OPTIONS.map((n) => [n, auditPagerLink({ perPage: n, page: "" })]));
  const auditPageHrefs = Array.from({ length: auditPages }, (_, i) => auditPagerLink({ page: i + 1 }));

  const msgPerPage = clampPerPage(sp.msgPerPage);
  const msgTotal = (await q<{ n: number }>("SELECT count(*)::int AS n FROM messages"))[0]?.n ?? 0;
  const msgPage = clampPage(sp.msgPage, Math.ceil(msgTotal / msgPerPage));
  const history = await q<{ id: string; label: string | null; people: { title?: string; first: string; last: string }[] | null; subject: string | null; channel: string; kind: string; created_by: string | null; status: string; to_addr: string | null; error: string | null; created_at: string; sent_at: string | null }>(
    `SELECT m.id, p.label, (SELECT subject FROM updates WHERE id=m.update_id) AS subject, (SELECT json_agg(json_build_object('title', title, 'first', first_name, 'last', last_name) ORDER BY position) FROM party_members WHERE party_id=p.id) AS people, m.channel, m.kind, m.created_by, m.status, m.to_addr, m.error, m.created_at, m.sent_at
       FROM messages m LEFT JOIN parties p ON p.id=m.party_id ORDER BY m.created_at DESC LIMIT $1 OFFSET $2`, [msgPerPage, (msgPage - 1) * msgPerPage]);
  const msgPagerLink = (patch: { page?: number | ""; perPage?: number }) =>
    buildLink({ msgPage: patch.page !== undefined ? String(patch.page) : undefined, msgPerPage: patch.perPage !== undefined ? String(patch.perPage) : undefined });
  const msgPages = Math.max(1, Math.ceil(msgTotal / msgPerPage));
  const msgPerPageHrefs = Object.fromEntries(PER_PAGE_OPTIONS.map((n) => [n, msgPagerLink({ perPage: n, page: "" })]));
  const msgPageHrefs = Array.from({ length: msgPages }, (_, i) => msgPagerLink({ page: i + 1 }));

  return (
    <>
      <form action={saveNotifications} className="a-panel a-form">
        {saved && <p className="a-ok">Saved.</p>}
        <p className="a-note">Emails go to {me.email}.</p>
        {NOTICE_KINDS.filter((k) => k !== "gift" || hasFeature("gifts")).map((k) => (
          <label key={k} className="a-check"><input type="checkbox" name={k} defaultChecked={on(k)} /> {NOTICE_LABEL[k]}</label>
        ))}
        <label className="a-check"><input type="checkbox" name="off" defaultChecked={off} /> <b>Turn all of these off for now</b></label>
        {demoMode() && <p className="a-note">This is a demo, so saving is switched off. On your own site it works.</p>}
        <div className="a-row-actions"><button className="a-btn" disabled={demoMode()}>Save</button></div>
      </form>

      {auditOn && (
        <section className="a-panel" id="audit">
          <h2>Audit Activity</h2>
          <p className="a-note">Every sign-in and change made in this admin.</p>
          <Pager page={auditPage} perPage={auditPerPage} total={auditTotal} perPageHrefs={auditPerPageHrefs} pageHrefs={auditPageHrefs} />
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
      )}

      <section className="a-panel" id="messages">
        <h2>Recent Messages Activity</h2>
        <p className="a-note">Invitations, reminders, updates and entry passes sent by email or text.</p>
        <Pager page={msgPage} perPage={msgPerPage} total={msgTotal} perPageHrefs={msgPerPageHrefs} pageHrefs={msgPageHrefs} />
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
    </>
  );
}
