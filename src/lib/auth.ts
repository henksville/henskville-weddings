import "server-only";
import { cookies, headers } from "next/headers";
import { q, one } from "./db";
import { newToken, sha256 } from "./secure";
import { PLATFORM } from "./platform";
import { COOKIE_PREFIX } from "./local";

export type Role = "platform" | "owner" | "admin" | "planner";
export type Admin = {
  id: string; email: string; name: string | null; role: Role;
  totp_enabled: boolean; totp_last_step: number;
};
type Stage = "mfa" | "full";

const prod = process.env.NODE_ENV === "production";
// "__Host-" cookies must be Secure, which plain http://localhost can't always satisfy.
export const COOKIE = prod ? `__Host-${COOKIE_PREFIX}_admin` : `${COOKIE_PREFIX}_admin`;
const LIFETIME = { mfa: 10 * 60, full: 12 * 60 * 60 } as const; // seconds

export const ROLE_LABEL: Record<Role, string> = { platform: PLATFORM.supportLabel, owner: "Owner", admin: "Admin", planner: "Planner" };

export const ownerEmails = () =>
  (process.env.ADMIN_OWNER_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

/** Henskville staff who support this client. Their accounts are created on first sign-in, like owners. */
export const platformEmails = () =>
  (process.env.PLATFORM_ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

export async function clientInfo() {
  const h = await headers();
  return {
    ip: (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "local",
    ua: (h.get("user-agent") || "").slice(0, 200),
  };
}

export async function audit(admin: Pick<Admin, "id" | "email"> | null, action: string, detail: object = {}, email?: string) {
  const { ip } = await clientInfo();
  await q("INSERT INTO audit_log (admin_id, admin_email, action, detail, ip) VALUES ($1,$2,$3,$4,$5)",
    [admin?.id ?? null, admin?.email ?? email ?? null, action, JSON.stringify(detail), ip]);
}

/** First sign-in of someone listed in PLATFORM_ADMIN_EMAILS or ADMIN_OWNER_EMAILS creates their account. */
export async function findOrBootstrapAdmin(email: string) {
  const existing = await one<Admin & { disabled: boolean }>("SELECT * FROM admins WHERE email=$1", [email]);
  if (existing) return existing.disabled ? null : existing;
  const role = platformEmails().includes(email) ? "platform" : ownerEmails().includes(email) ? "owner" : null;
  if (!role) return null;
  return one<Admin>("INSERT INTO admins (email, role) VALUES ($1,$2) ON CONFLICT (email) DO NOTHING RETURNING *", [email, role]);
}

export async function startSession(adminId: string, stage: Stage) {
  const token = newToken();
  const { ip, ua } = await clientInfo();
  await q(
    `INSERT INTO admin_sessions (token_hash, admin_id, stage, ip, user_agent, expires_at)
     VALUES ($1,$2,$3,$4,$5, now() + ($6 || ' seconds')::interval)`,
    [sha256(token), adminId, stage, ip, ua, String(LIFETIME[stage])],
  );
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, secure: prod, sameSite: "lax", path: "/", maxAge: LIFETIME[stage],
  });
}

export async function endSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await q("DELETE FROM admin_sessions WHERE token_hash=$1", [sha256(t)]);
  jar.delete(COOKIE);
}

/** The signed-in admin for this request at the given stage, or null. */
export async function currentAdmin(stage: Stage = "full"): Promise<(Admin & { session_id: string; failed: number }) | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  return one(
    `SELECT a.id, a.email, a.name, a.role, a.totp_enabled, a.totp_last_step, s.id AS session_id, s.failed
       FROM admin_sessions s JOIN admins a ON a.id = s.admin_id
      WHERE s.token_hash=$1 AND s.stage=$2 AND s.expires_at > now() AND NOT a.disabled`,
    [sha256(t), stage],
  );
}

export const can = {
  manageAdmins: (r: Role) => r === "owner" || r === "platform",
  viewAudit: (r: Role) => r === "owner" || r === "admin" || r === "platform",
  /** Colours, fonts, images and the package: set up by Henskville from the couple's board. */
  editTheme: (r: Role) => r === "platform",
  /** Couple facts and the menu. */
  editSettings: (r: Role) => r === "owner" || r === "platform",
  /** Where gift money goes stays with the couple only. */
  managePayments: (r: Role) => r === "owner",
  exportPasswords: (r: Role) => r !== "planner",
};
