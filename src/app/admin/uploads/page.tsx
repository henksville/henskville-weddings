import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { currentAdmin } from "@/lib/auth";
import { AdminNav } from "../nav";
import { Review, type Up } from "./review";
import { requireFeature } from "@/lib/features";

export default function UploadsPage({ searchParams }: PageProps<"/admin/uploads">) {
  return (
    <main className="a-wide">
      <AdminNav active="uploads" />
      <h1>Guest photos &amp; videos</h1>
      <p className="a-note">Everything guests share arrives here first. Approve to add it to the shared gallery for confirmed guests; hide to keep it just for you.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}><Body searchParams={searchParams} /></Suspense>
    </main>
  );
}

const TABS = [["review", "To review"], ["approved", "Approved"], ["hidden", "Hidden"]] as const;

async function Body({ searchParams }: { searchParams: PageProps<"/admin/uploads">["searchParams"] }) {
  await connection();
  requireFeature("uploads");
  if (!(await currentAdmin("full"))) redirect("/admin/login");
  const sp = await searchParams;
  const tab = TABS.find(([k]) => k === sp.show)?.[0] ?? "review";
  const counts = await q<{ status: string; n: number; bytes: number }>("SELECT status, count(*)::int AS n, coalesce(sum(size),0)::float AS bytes FROM guest_uploads GROUP BY status");
  const rows = await q<Up>("SELECT id, pathname, content_type, size, caption, from_label, status, created_at FROM guest_uploads WHERE status=$1 ORDER BY created_at DESC LIMIT 400", [tab]);
  const total = counts.reduce((a, c) => a + c.bytes, 0);
  return (
    <>
      <div className="a-tabs">
        {TABS.map(([k, l]) => <Link key={k} href={`/admin/uploads?show=${k}`} className={`a-tab${k === tab ? " on" : ""}`}>{l} ({counts.find((c) => c.status === k)?.n ?? 0})</Link>)}
      </div>
      <p className="a-note">Storage used by guest uploads: {(total / 1024 / 1024 / 1024).toFixed(2)} GB</p>
      <Review rows={rows} tab={tab} />
    </>
  );
}
