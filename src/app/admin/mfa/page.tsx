import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { MfaForm } from "../forms";

export default function MfaPage() {
  return (
    <main className="a-card">
      <h1>Two-step sign-in</h1>
      <p className="a-note">Open your authenticator app and enter the 6-digit code for this wedding website.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}>
        <Gate />
      </Suspense>
    </main>
  );
}

async function Gate() {
  await connection();
  const admin = await currentAdmin("mfa");
  if (!admin) redirect("/admin/login");
  if (!admin.totp_enabled) redirect("/admin/mfa/setup");
  return <MfaForm />;
}
