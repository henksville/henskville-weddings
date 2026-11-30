import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { can, currentAdmin } from "@/lib/auth";
import { getContent } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { AdminNav } from "../nav";
import { ContentEditor } from "./editor";

export default function ContentPage() {
  return (
    <main className="a-wide">
      <AdminNav active="content" />
      <h1>Site content</h1>
      <p className="a-note">What confirmed guests see on the wedding website. Make your changes, then press Save. Guests see them straight away.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Editor /></Suspense>
    </main>
  );
}

async function Editor() {
  await connection();
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  const s = await getSettings();
  return <ContentEditor initial={await getContent()} isOwner={can.managePayments(me.role)} listName={s.restricted.enabled ? s.restricted.name : null} />;
}
