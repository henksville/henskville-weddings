import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { DemoLoginForm, LoginForm } from "../forms";
import { demoMode } from "@/lib/demo";

export default function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <main className="a-card">
      <h1>Sign in</h1>
      <p className="a-note">For the couple and the people they invite. We will email you a 6-digit code.</p>
      <Suspense fallback={<p className="a-note">Loading…</p>}>
        <Login searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Login({ searchParams }: { searchParams: PageProps<"/admin/login">["searchParams"] }) {
  await connection();
  if (await currentAdmin("full")) redirect("/admin");
  const sp = await searchParams;
  if (demoMode()) {
    return (
      <>
        <p className="a-warn"><b>Demo admin.</b> Use the demo email and password from your Theodunzes Designs account. Look around freely: nothing is sent to anyone.</p>
        <DemoLoginForm />
        <p className="a-note" style={{ marginTop: "1.2rem" }}>On your own website you sign in with a 6-digit code we email you, then a code from an authenticator app (such as Google Authenticator, Microsoft Authenticator, Duo Mobile or ID.me Authenticator). You set that up the first time you sign in.</p>
      </>
    );
  }
  return <LoginForm locked={sp.locked === "1"} />;
}
