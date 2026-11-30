import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { currentAdmin } from "@/lib/auth";
import { pendingSecret } from "@/lib/mfa";
import { otpauthUrl } from "@/lib/totp";
import { getSettings } from "@/lib/settings";
import { SetupForm } from "../../forms";

export default function SetupPage() {
  return (
    <main className="a-card">
      <h1>Set up two-step sign-in</h1>
      <p className="a-note">You only do this once. You will need an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or 1Password.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}>
        <Setup />
      </Suspense>
    </main>
  );
}

async function Setup() {
  await connection();
  const admin = await currentAdmin("mfa");
  if (!admin) redirect("/admin/login");
  if (admin.totp_enabled) redirect("/admin/mfa");
  const secret = await pendingSecret(admin.id);
  const svg = await QRCode.toString(otpauthUrl(secret, admin.email, (await getSettings()).couple.names), { type: "svg", margin: 1, width: 200 });
  return (
    <>
      <ol className="a-steps">
        <li>In your authenticator app, tap <b>Add</b> (or <b>+</b>) and scan this code.</li>
      </ol>
      <div className="a-qr" dangerouslySetInnerHTML={{ __html: svg }} />
      <details className="a-note"><summary>Can&rsquo;t scan? Enter this key instead</summary>
        <code className="a-secret">{secret.match(/.{1,4}/g)?.join(" ")}</code></details>
      <ol className="a-steps" start={2}><li>Type the code the app shows to confirm.</li></ol>
      <SetupForm />
    </>
  );
}
