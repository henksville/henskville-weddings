"use server";
import { afterAdminSignIn } from "@/lib/admin-next";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, one } from "@/lib/db";
import {
  audit, can, clientInfo, currentAdmin, endSession, findOrBootstrapAdmin, ROLE_LABEL, startSession, type Role,
} from "@/lib/auth";
import { sendEmail, loginCodeEmail, inviteEmail } from "@/lib/email";
import { totpKey } from "@/lib/mfa";
import { decrypt, normaliseRecovery, recoveryCode, sha256, sixDigitCode, safeEqual } from "@/lib/secure";
import { verifyTotp } from "@/lib/totp";
import { getSettings, siteUrl } from "@/lib/settings";
import { DEMO_BLOCKED, demoAdminEmail, demoCredentialsOk, demoMode } from "@/lib/demo";

export type FormState = { ok?: boolean; error?: string; message?: string; email?: string; step?: "email" | "code"; codes?: string[] } | undefined;

const emailOf = (fd: FormData) => String(fd.get("email") || "").trim().toLowerCase();
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
const codeHash = (email: string, code: string) => sha256(`login:${email}:${code}`);

// ---------- Step 1: email -> one-time code ----------
export async function requestCode(_: FormState, fd: FormData): Promise<FormState> {
  const email = emailOf(fd);
  if (!validEmail(email)) return { step: "email", error: "Please enter a valid email address." };
  const { ip } = await clientInfo();
  const generic: FormState = {
    step: "code", email,
    message: "If this email belongs to an admin, a 6-digit code is on its way. It expires in 10 minutes.",
  };

  const recent = await one<{ n: number }>(
    "SELECT count(*)::int AS n FROM admin_login_codes WHERE (email=$1 AND created_at > now() - interval '15 minutes') OR (ip=$2 AND created_at > now() - interval '1 hour')",
    [email, ip],
  );
  if ((recent?.n ?? 0) >= 5) {
    await audit(null, "login.rate_limited", {}, email);
    return { step: "email", error: "Too many codes requested. Please wait 15 minutes and try again." };
  }

  const admin = await findOrBootstrapAdmin(email);
  // Always record a row (even for unknown emails) so rate limiting covers guessing too.
  const code = sixDigitCode();
  await q("UPDATE admin_login_codes SET used=true WHERE email=$1 AND NOT used", [email]);
  await q("INSERT INTO admin_login_codes (email, code_hash, ip, expires_at) VALUES ($1,$2,$3, now() + interval '10 minutes')",
    [email, admin ? codeHash(email, code) : "none", ip]);

  if (!admin) { await audit(null, "login.unknown_email", {}, email); return generic; }
  try {
    const m = loginCodeEmail(await getSettings(), code);
    await sendEmail({ to: email, ...m });
  } catch {
    return { step: "email", error: "We could not send the email just now. Please try again shortly." };
  }
  await audit(admin, "login.code_sent");
  return generic;
}

// ---------- Sales demos only: shared email + password, no emailed code or authenticator ----------
export async function demoSignIn(_: FormState, fd: FormData): Promise<FormState> {
  if (!demoMode()) return { error: "Demo sign-in is not available on this site." };
  const { ip } = await clientInfo();
  const fails = await one<{ n: number }>("SELECT count(*)::int AS n FROM guest_attempts WHERE ip=$1 AND NOT ok AND created_at > now() - interval '15 minutes'", [`demo-admin:${ip}`]);
  if ((fails?.n ?? 0) >= 10) return { error: "Too many tries. Please wait 15 minutes." };
  const ok = demoCredentialsOk(emailOf(fd), String(fd.get("password") || ""));
  await q("INSERT INTO guest_attempts (ip, ok) VALUES ($1,$2)", [`demo-admin:${ip}`, ok]);
  if (!ok) return { error: "That demo email or password is not right. Copy them from your Theodunzes Designs account." };
  const email = demoAdminEmail();
  const admin = (await one<{ id: string; email: string }>("SELECT id, email FROM admins WHERE email=$1 AND NOT disabled", [email]))
    ?? (await one<{ id: string; email: string }>("INSERT INTO admins (email, name, role) VALUES ($1,'Demo','owner') ON CONFLICT (email) DO UPDATE SET disabled=false RETURNING id, email", [email]));
  await startSession(admin!.id, "full");
  await audit(admin, "login.demo");
  redirect(await afterAdminSignIn());
}

// ---------- Step 2: code -> half-signed-in session, then two-step ----------
export async function verifyCode(_: FormState, fd: FormData): Promise<FormState> {
  const email = emailOf(fd);
  const code = String(fd.get("code") || "").replace(/\D/g, "");
  const row = await one<{ id: string; code_hash: string; attempts: number }>(
    "SELECT id, code_hash, attempts FROM admin_login_codes WHERE email=$1 AND NOT used AND expires_at > now() ORDER BY created_at DESC LIMIT 1",
    [email],
  );
  if (!row || row.attempts >= 5) {
    if (row) await q("UPDATE admin_login_codes SET used=true WHERE id=$1", [row.id]);
    return { step: "code", email, error: "That code has expired. Please request a new one." };
  }
  if (code.length !== 6 || !safeEqual(row.code_hash, codeHash(email, code))) {
    await q("UPDATE admin_login_codes SET attempts = attempts + 1 WHERE id=$1", [row.id]);
    await audit(null, "login.code_wrong", {}, email);
    return { step: "code", email, error: "That code is not right. Please check the email and try again." };
  }
  await q("UPDATE admin_login_codes SET used=true WHERE id=$1", [row.id]);
  const admin = await findOrBootstrapAdmin(email);
  if (!admin) return { step: "email", error: "This account is not active." };
  await startSession(admin.id, "mfa");
  await audit(admin, "login.code_ok");
  redirect(admin.totp_enabled ? "/admin/mfa" : "/admin/mfa/setup");
}

async function upgradeToFull(adminId: string, mfaSessionId: string) {
  await q("DELETE FROM admin_sessions WHERE id=$1", [mfaSessionId]);
  await q("UPDATE admins SET last_login_at=now() WHERE id=$1", [adminId]);
  await startSession(adminId, "full");
}

async function failMfa(sessionId: string, failed: number): Promise<FormState> {
  if (failed + 1 >= 5) {
    await q("DELETE FROM admin_sessions WHERE id=$1", [sessionId]);
    redirect("/admin/login?locked=1");
  }
  await q("UPDATE admin_sessions SET failed = failed + 1 WHERE id=$1", [sessionId]);
  return { error: "That code did not work. Check your authenticator app and try again." };
}

// ---------- Two-step: authenticator code or recovery code ----------
export async function verifyMfa(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await currentAdmin("mfa");
  if (!admin) redirect("/admin/login");
  const input = String(fd.get("code") || "").trim();
  const row = await one<{ totp_secret_enc: string }>("SELECT totp_secret_enc FROM admins WHERE id=$1", [admin.id]);

  if (/^\d{6}$/.test(input.replace(/\s/g, "")) && row?.totp_secret_enc) {
    const step = verifyTotp(decrypt(row.totp_secret_enc, totpKey()), input.replace(/\s/g, ""), Date.now(), Number(admin.totp_last_step));
    if (step === null) { await audit(admin, "login.mfa_wrong"); return failMfa(admin.session_id, admin.failed); }
    await q("UPDATE admins SET totp_last_step=$2 WHERE id=$1", [admin.id, step]);
    await upgradeToFull(admin.id, admin.session_id);
    await audit(admin, "login.success", { method: "authenticator" });
    redirect(await afterAdminSignIn());
  }

  const rc = normaliseRecovery(input);
  if (rc.length === 8) {
    const used = await one("UPDATE admin_recovery_codes SET used_at=now() WHERE admin_id=$1 AND code_hash=$2 AND used_at IS NULL RETURNING id",
      [admin.id, sha256(`recovery:${rc}`)]);
    if (used) {
      await upgradeToFull(admin.id, admin.session_id);
      await audit(admin, "login.success", { method: "recovery_code" });
      redirect("/admin?recovery=1");
    }
  }
  await audit(admin, "login.mfa_wrong");
  return failMfa(admin.session_id, admin.failed);
}

// ---------- First-time two-step setup ----------
export async function confirmSetup(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await currentAdmin("mfa");
  if (!admin) redirect("/admin/login");
  if (admin.totp_enabled) redirect("/admin/mfa");
  const row = await one<{ totp_pending_enc: string | null }>("SELECT totp_pending_enc FROM admins WHERE id=$1", [admin.id]);
  if (!row?.totp_pending_enc) return { error: "Setup expired. Please reload this page." };
  const code = String(fd.get("code") || "").replace(/\s/g, "");
  const step = verifyTotp(decrypt(row.totp_pending_enc, totpKey()), code);
  if (step === null) return failMfa(admin.session_id, admin.failed);

  await q("UPDATE admins SET totp_secret_enc=totp_pending_enc, totp_pending_enc=NULL, totp_enabled=true, totp_last_step=$2 WHERE id=$1", [admin.id, step]);
  await upgradeToFull(admin.id, admin.session_id);
  await audit(admin, "mfa.enrolled");
  redirect("/admin/recovery?new=1");
}

/** Creates a fresh set of 10 recovery codes (replacing any old ones) and returns them once. */
export async function generateRecoveryCodes(): Promise<FormState> {
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  const codes = Array.from({ length: 10 }, recoveryCode);
  await q("DELETE FROM admin_recovery_codes WHERE admin_id=$1", [me.id]);
  for (const c of codes) {
    await q("INSERT INTO admin_recovery_codes (admin_id, code_hash) VALUES ($1,$2)", [me.id, sha256(`recovery:${normaliseRecovery(c)}`)]);
  }
  await audit(me, "mfa.recovery_codes_created");
  return { ok: true, codes };
}

export async function logout() {
  const admin = await currentAdmin("full");
  await endSession();
  if (admin) await audit(admin, "logout");
  redirect("/admin/login");
}

// ---------- Managing admins (Owners only) ----------
async function requireOwner() {
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (!can.manageAdmins(me.role)) throw new Error("Only Owners can manage admins.");
  return me;
}
const roleOf = (fd: FormData): Role | null => {
  const r = String(fd.get("role") || "");
  return r === "owner" || r === "admin" || r === "planner" ? r : null;
};
async function ownersLeftAfter(excludeId: string) {
  const r = await one<{ n: number }>("SELECT count(*)::int AS n FROM admins WHERE role='owner' AND NOT disabled AND id<>$1", [excludeId]);
  return r?.n ?? 0;
}

export async function addAdmin(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireOwner();
  if (demoMode()) return { error: DEMO_BLOCKED };
  const email = emailOf(fd), role = roleOf(fd), name = String(fd.get("name") || "").trim().slice(0, 80) || null;
  if (!validEmail(email)) return { error: "Please enter a valid email address." };
  if (!role) return { error: "Please choose a role." };
  const existing = await one<{ disabled: boolean }>("SELECT disabled FROM admins WHERE email=$1", [email]);
  if (existing && !existing.disabled) return { error: "That person is already an admin." };
  if (existing) await q("UPDATE admins SET disabled=false, role=$2, name=coalesce($3,name) WHERE email=$1", [email, role, name]);
  else await q("INSERT INTO admins (email, name, role, created_by) VALUES ($1,$2,$3,$4)", [email, name, role, me.id]);
  await audit(me, "admin.added", { email, role });
  try {
    await sendEmail({ to: email, ...inviteEmail(await getSettings(), await siteUrl(), ROLE_LABEL[role], me.name || me.email) });
  } catch {
    revalidatePath("/admin");
    return { ok: true, message: `Added ${email}, but the invite email failed. Ask them to sign in at /admin.` };
  }
  revalidatePath("/admin");
  return { ok: true, message: `Added ${email} as ${ROLE_LABEL[role]} and sent an invite.` };
}

export async function changeRole(fd: FormData) {
  const me = await requireOwner();
  if (demoMode()) return;
  const id = String(fd.get("id")), role = roleOf(fd);
  if (!role) return;
  const target = await one<{ email: string; role: Role }>("SELECT email, role FROM admins WHERE id=$1", [id]);
  if (!target || (target.role === "platform" && me.role !== "platform")) return; // only Henskville changes its own staff
  if (target.role === "owner" && role !== "owner" && (await ownersLeftAfter(id)) === 0) return; // keep at least one owner
  await q("UPDATE admins SET role=$2 WHERE id=$1", [id, role]);
  await audit(me, "admin.role_changed", { email: target.email, from: target.role, to: role });
  revalidatePath("/admin");
}

export async function removeAdmin(fd: FormData) {
  const me = await requireOwner();
  if (demoMode()) return;
  const id = String(fd.get("id"));
  const target = await one<{ email: string; role: Role }>("SELECT email, role FROM admins WHERE id=$1", [id]);
  if (!target || id === me.id || (target.role === "platform" && me.role !== "platform")) return;
  if (target.role === "owner" && (await ownersLeftAfter(id)) === 0) return;
  await q("UPDATE admins SET disabled=true WHERE id=$1", [id]);
  await q("DELETE FROM admin_sessions WHERE admin_id=$1", [id]);
  await audit(me, "admin.removed", { email: target.email });
  revalidatePath("/admin");
}

export async function resetTwoStep(fd: FormData) {
  const me = await requireOwner();
  if (demoMode()) return;
  const id = String(fd.get("id"));
  const target = await one<{ email: string; role: Role }>("SELECT email, role FROM admins WHERE id=$1", [id]);
  if (!target || id === me.id || (target.role === "platform" && me.role !== "platform")) return;
  await q("UPDATE admins SET totp_enabled=false, totp_secret_enc=NULL, totp_pending_enc=NULL, totp_last_step=0 WHERE id=$1", [id]);
  await q("DELETE FROM admin_recovery_codes WHERE admin_id=$1", [id]);
  await q("DELETE FROM admin_sessions WHERE admin_id=$1", [id]);
  await audit(me, "admin.two_step_reset", { email: target.email });
  revalidatePath("/admin");
}
