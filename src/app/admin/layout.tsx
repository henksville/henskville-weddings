import type { Metadata } from "next";
import "./admin.css";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="a-shell">
      <header className="a-top"><span className="a-mono">A &amp; H</span> <span>Admin</span></header>
      {children}
    </div>
  );
}
