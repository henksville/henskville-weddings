import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

// Sales demos only (scripts/demo.mjs sets DEMO_MODE=1). Prospects sign in to the admin with a shared demo
// email and password instead of an emailed code and authenticator app, and can look around freely, but
// nothing is sent to anyone and the demo's admins and settings can't be changed.
// Client sites never set DEMO_MODE, so none of this exists there.

export const demoMode = () =>
  process.env.DEMO_MODE === "1" && !!process.env.DEMO_ADMIN_EMAIL && (process.env.DEMO_ADMIN_PASSWORD ?? "").length >= 8;

export const demoAdminEmail = () => (process.env.DEMO_ADMIN_EMAIL || "").trim().toLowerCase();

/** Compares in constant time, so the check doesn't leak how much of the password was right. */
export function demoCredentialsOk(email: string, password: string) {
  if (!demoMode()) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return email.trim().toLowerCase() === demoAdminEmail() && timingSafeEqual(h(password), h(process.env.DEMO_ADMIN_PASSWORD!));
}

export const DEMO_BLOCKED = "This is a demo, so this is switched off. On your own site it works.";

/** For server actions that send messages or change the demo for everyone: an error to show, or null. */
export const demoBlocked = () => (demoMode() ? DEMO_BLOCKED : null);
