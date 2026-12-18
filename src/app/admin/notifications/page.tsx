import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { one } from "@/lib/db";
import { NOTICE_KINDS, NOTICE_LABEL, noticeRole, wantsNotice } from "@/lib/notify-core";
import { AdminNav } from "../nav";
import { hasFeature } from "@/lib/plans";
import { demoMode } from "@/lib/demo";
import { saveNotifications } from "./actions";

export const metadata = { title: "Alerts settings" };

type SP = { saved?: string };

export default function NotificationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <main className="a-wide">
      <AdminNav active="notifications" />
      <h1>Alerts settings</h1>
      <p className="a-note">Emails to you when something happens on the website. This is only for you; other admins choose their own. You can turn any of them off.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Body searchParams={searchParams} /></Suspense>
    </main>
  );
}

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

  return (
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
  );
}
