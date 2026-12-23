import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { navItems } from "@/lib/settings-core";
import { hasFeature } from "@/lib/plans";
import { currentParty } from "@/lib/guests";
import { guestSignOut } from "./actions";
import { SignOutButton } from "../sign-out";
import { GuestNav } from "./ui";
import "./guest.css";
import "./pages.css";
import "./directions.css";
import "./royal.css";
import "./looks.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function GuestLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="g-shell">
      <Suspense fallback={null}><PreviewBar /></Suspense>
      <header className="g-top">
        <Suspense fallback={<span className="g-mono" />}><Mono /></Suspense>
        <Suspense fallback={<span />}><Nav /></Suspense>
        <SignOutButton action={guestSignOut} triggerClass="g-link" buttonClass="g-btn" message="You’ll need your personal password from your invitation to get back in." />
      </header>
      {children}
    </div>
  );
}

async function Nav() {
  await connection();
  const p = await currentParty();
  if (!p || p.status === "pending") return <span />;
  // The couple's own page names and hidden pages (Settings > Website pages). Pages outside the client's
  // package are left out too (and 404 on their own).
  const pages = navItems(await getSettings()).filter(([h]) => h !== "/share" || hasFeature("uploads"));
  return <GuestNav pages={pages} full={p.status === "attending"} />;
}

async function Mono() {
  await connection();
  return <Link href="/" className="g-mono">{(await getSettings()).couple.monogram}</Link>;
}

const AS_LABEL = { pending: "has not replied yet", attending: "is coming", declined: "is not coming" } as const;

async function PreviewBar() {
  await connection();
  const p = await currentParty();
  if (!p?.preview) return null;
  return (
    <div className="g-preview" role="status">
      <span><b>Admin preview:</b> {p.label}, as a guest who {AS_LABEL[p.preview]}. Nothing here is saved.</span>
      <form action={guestSignOut}><button>Exit preview</button></form>
    </div>
  );
}
