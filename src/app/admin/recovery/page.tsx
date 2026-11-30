import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { one } from "@/lib/db";
import { currentAdmin } from "@/lib/auth";
import { RecoveryForm } from "../forms";

export default function RecoveryPage({ searchParams }: PageProps<"/admin/recovery">) {
  return (
    <main className="a-card">
      <h1>Recovery codes</h1>
      <Suspense fallback={<p className="a-note">Loading…</p>}>
        <Recovery searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Recovery({ searchParams }: { searchParams: PageProps<"/admin/recovery">["searchParams"] }) {
  await connection();
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  const sp = await searchParams;
  const left = await one<{ n: number }>("SELECT count(*)::int AS n FROM admin_recovery_codes WHERE admin_id=$1 AND used_at IS NULL", [me.id]);
  const n = left?.n ?? 0;
  return (
    <>
      {sp.new === "1" && <p className="a-ok">Two-step sign-in is on.</p>}
      <p className="a-note">
        If you ever lose your phone, a recovery code lets you sign in once without the authenticator app.
        Keep them in your password manager or print them and store them somewhere safe.
      </p>
      {n > 0 && <p className="a-note">You have {n} unused code{n === 1 ? "" : "s"}. Creating new ones replaces them.</p>}
      <RecoveryForm hasCodes={n > 0} />
    </>
  );
}
