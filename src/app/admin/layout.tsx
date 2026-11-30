import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { getSettings } from "@/lib/settings";
import "./admin.css";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

/** The couple's monogram from Settings (e.g. "K & L"). */
async function Monogram() {
  await connection();
  return <>{(await getSettings()).couple.monogram}</>;
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="a-shell">
      <header className="a-top"><span className="a-mono"><Suspense fallback={null}><Monogram /></Suspense></span> <span>Admin</span></header>
      {children}
    </div>
  );
}
