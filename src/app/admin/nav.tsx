import Link from "next/link";
import { hasFeature } from "@/lib/plans";
import { demoMode } from "@/lib/demo";

type Key = "home" | "guests" | "invites" | "cards" | "content" | "uploads" | "gifts" | "checkin" | "settings" | "notifications" | "audit" | "messages" | "privacy";
type Group = { key: string; label: string; href: string; tabs: [Key, string, string][] };

/** Pages that live under one menu item, shown as tabs below the menu (like the tabs in Site content). Only sections the package includes. */
const groups = (): Group[] => [
  { key: "guests", label: "Guests & RSVPs", href: "/admin/guests", tabs: [["guests", "/admin/guests", "Guests & RSVPs"], ["invites", "/admin/invites", "Invitations"], ...(hasFeature("cards") ? [["cards", "/admin/cards", "Printed cards"] as [Key, string, string]] : [])] },
  {
    key: "notifications", label: "Notification", href: "/admin/notifications", tabs: [
      ["notifications", "/admin/notifications", "Alerts settings"],
      ["audit", "/admin/notifications/audit", "Audit Activity"],
      ["messages", "/admin/notifications/messages", "Message Activity"],
      ...(hasFeature("gifts") ? [["gifts", "/admin/gifts", "Gifts"] as [Key, string, string]] : []),
    ],
  },
  { key: "settings", label: "Settings", href: "/admin/settings", tabs: [["settings", "/admin/settings", "Settings"], ["privacy", "/admin/privacy", "Data & privacy"]] },
];

/** Sections the client's package includes. Pages and actions check the package again on the server. */
export function AdminNav({ active }: { active: Key }) {
  const demo = demoMode();
  const [guests, notices, preferences] = groups();
  const group = [guests, notices, preferences].find((g) => g.tabs.some(([k]) => k === active));
  const item = (key: Key, href: string, label: string) => (
    <Link href={href} className={active === key ? "on" : ""}>{label}</Link>
  );
  const grouped = (g: Group) => <Link href={g.href} className={group === g ? "on" : ""}>{g.label}</Link>;
  return (
    <>
    {demo && <p className="a-warn" style={{ margin: "0 0 1rem" }}><b>Demo.</b> Everything here is made up and shared with other couples trying the demo. Nothing is sent to anyone, and some changes are switched off.</p>}
    <nav className="a-nav" aria-label="Admin sections">
      {item("home", "/admin", "Dashboard")}
      {grouped(guests)}
      {item("content", "/admin/content", "Site content")}
      {hasFeature("uploads") && item("uploads", "/admin/uploads", "Guest photos")}
      {grouped(notices)}
      {hasFeature("checkin") && item("checkin", "/admin/checkin", "Check-in")}
      {grouped(preferences)}
    </nav>
    {group && group.tabs.length > 1 && (
      <div className="a-tabs a-subnav" aria-label={`${group.label} pages`}>
        {group.tabs.map(([k, href, label]) => <Link key={k} href={href} className={active === k ? "on" : ""} aria-current={active === k ? "page" : undefined}>{label}</Link>)}
      </div>
    )}
    </>
  );
}
