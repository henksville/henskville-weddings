import Link from "next/link";
import { hasFeature } from "@/lib/plans";
import { demoMode } from "@/lib/demo";

type Key = "home" | "guests" | "invites" | "cards" | "content" | "uploads" | "gifts" | "checkin" | "settings";

/** Sections the client's package includes. Pages and actions check the package again on the server. */
export function AdminNav({ active }: { active: Key }) {
  const demo = demoMode();
  const item = (key: Key, href: string, label: string) => (
    <Link href={href} className={active === key ? "on" : ""}>{label}</Link>
  );
  return (
    <>
    {demo && <p className="a-warn" style={{ margin: "0 0 1rem" }}><b>Demo.</b> Everything here is made up and shared with other couples trying the demo. Nothing is sent to anyone, and some changes are switched off.</p>}
    <nav className="a-nav" aria-label="Admin sections">
      {item("home", "/admin", "Dashboard")}
      {item("guests", "/admin/guests", "Guests & RSVPs")}
      {item("invites", "/admin/invites", "Invitations")}
      {hasFeature("cards") && item("cards", "/admin/cards", "Printed cards")}
      {item("content", "/admin/content", "Site content")}
      {hasFeature("uploads") && item("uploads", "/admin/uploads", "Guest photos")}
      {hasFeature("gifts") && item("gifts", "/admin/gifts", "Gifts")}
      {hasFeature("checkin") && item("checkin", "/admin/checkin", "Check-in")}
      {item("settings", "/admin/settings", "Settings")}
    </nav>
    </>
  );
}
