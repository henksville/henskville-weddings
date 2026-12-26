import "server-only";
import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { q, one } from "./db";
import { totpKey } from "./mfa";
import { decrypt, encrypt, newToken, sha256 } from "./secure";
import { makeGuestPassword, normaliseGuestPassword, sampleChoice, type MenuChoice } from "./guestcore";
import { getSettings } from "./settings";
import { COOKIE_PREFIX } from "./local";

/**
 * Guest passwords stay valid until the end of Settings > "guests can sign in until" (usually a week after the
 * wedding). Counted to 10:00 UTC the next morning, which is the early hours of that night in every US time zone.
 */
export async function accessEndsAt(): Promise<Date> {
  const day = (await getSettings()).accessEnds;
  return new Date(Date.parse(`${day}T23:59:59Z`) + 10 * 3600 * 1000);
}
export const accessEnded = async () => Date.now() > (await accessEndsAt()).getTime();
const prod = process.env.NODE_ENV === "production";
export const GUEST_COOKIE = prod ? `__Host-${COOKIE_PREFIX}_guest` : `${COOKIE_PREFIX}_guest`;

// Separate keys for encrypting and for looking up guest passwords, derived from the one secret.
const subkey = (label: string) => createHmac("sha256", Buffer.from(totpKey(), "base64")).update(label).digest();
const encKey = () => subkey("guest-password-encryption").toString("base64");
export const pwLookup = (pw: string) => createHmac("sha256", subkey("guest-password-lookup")).update(normaliseGuestPassword(pw)).digest("hex");
export const revealPw = (enc: string) => decrypt(enc, encKey());

/** A new unique password for a party, returned with its stored forms. */
export async function newPartyPassword(first: string, last: string) {
  for (let i = 0; i < 20; i++) {
    const pw = makeGuestPassword(first, last), lookup = pwLookup(pw);
    if (!(await one("SELECT 1 FROM parties WHERE pw_lookup=$1", [lookup]))) return { pw, enc: encrypt(pw, encKey()), lookup };
  }
  throw new Error("Could not create a unique password.");
}

export type Member = { id: string; title: string; first_name: string; last_name: string; position: number; menu: MenuChoice | null };
export type Party = {
  id: string; label: string; status: "pending" | "attending" | "declined"; email: string | null; phone: string | null;
  address: string | null; relationship: string | null; admin_notes: string | null; guest_note: string | null;
  sms_ok: boolean; sms_agreed_at: string | null; ceremony: boolean; card_wanted: boolean | null; card_mailed_at: string | null; rsvp_due: string | null; rsvp_window: number; auto_reminders: number; rsvp_at: string | null; rsvp_by: string | null; pw_enc: string; created_at: string;
  /** When the party used its one meal change (null = not yet). */
  meal_changed_at: string | null;
};

export async function membersOf(partyId: string) {
  return q<Member>("SELECT id, title, first_name, last_name, position, menu FROM party_members WHERE party_id=$1 ORDER BY position", [partyId]);
}

export async function startGuestSession(partyId: string) {
  const token = newToken();
  const until = new Date(Math.min(Date.now() + 30 * 24 * 3600 * 1000, (await accessEndsAt()).getTime()));
  await q("INSERT INTO guest_sessions (token_hash, party_id, expires_at) VALUES ($1,$2,$3)", [sha256(token), partyId, until.toISOString()]);
  (await cookies()).set(GUEST_COOKIE, token, { httpOnly: true, secure: prod, sameSite: "lax", path: "/", expires: until });
}

export async function endGuestSession() {
  const jar = await cookies();
  const t = jar.get(GUEST_COOKIE)?.value;
  if (t) await q("DELETE FROM guest_sessions WHERE token_hash=$1", [sha256(t)]);
  jar.delete(GUEST_COOKIE);
}

export const PREVIEW_COOKIE = prod ? `__Host-${COOKIE_PREFIX}_preview` : `${COOKIE_PREFIX}_preview`;
export type PreviewAs = "pending" | "attending" | "declined";

/**
 * An admin's read-only look at the guest site as a given party. Only valid while that admin is signed in.
 * "as" lets them see the not-replied, coming and not-coming versions without changing the real reply.
 */
async function previewParty(): Promise<(Party & { members: Member[]; preview: PreviewAs }) | null> {
  const t = (await cookies()).get(PREVIEW_COOKIE)?.value;
  if (!t) return null;
  const pv = await one<{ admin_id: string; party_id: string; as_status: PreviewAs }>(
    "SELECT admin_id, party_id, as_status FROM guest_previews WHERE token_hash=$1 AND expires_at > now()", [sha256(t)]);
  if (!pv) return null;
  const { currentAdmin } = await import("./auth");
  const admin = await currentAdmin("full");
  if (!admin || admin.id !== pv.admin_id) return null;
  const p = await one<Party>("SELECT * FROM parties WHERE id=$1", [pv.party_id]);
  if (!p) return null;
  let members = await membersOf(p.id);
  // Show sample menus when previewing "coming" for someone who has not chosen yet.
  if (pv.as_status === "attending") {
    const sample = sampleChoice((await getSettings()).menu);
    members = members.map((m) => ({ ...m, menu: m.menu ?? sample }));
  }
  return { ...p, status: pv.as_status, rsvp_at: p.rsvp_at ?? new Date().toISOString(), members, preview: pv.as_status };
}

/** Records a preview and returns the cookie to set (the caller attaches it to its redirect response). */
export async function startPreview(adminId: string, partyId: string, as: PreviewAs) {
  const token = newToken();
  await q("INSERT INTO guest_previews (token_hash, admin_id, party_id, as_status, expires_at) VALUES ($1,$2,$3,$4, now() + interval '1 hour')",
    [sha256(token), adminId, partyId, as]);
  return { name: PREVIEW_COOKIE, value: token, options: { httpOnly: true, secure: prod, sameSite: "lax" as const, path: "/", maxAge: 3600 } };
}

export async function endPreview() {
  const jar = await cookies();
  const t = jar.get(PREVIEW_COOKIE)?.value;
  if (t) await q("DELETE FROM guest_previews WHERE token_hash=$1", [sha256(t)]);
  jar.delete(PREVIEW_COOKIE);
}

/** The signed-in guest party for this request (or an admin's preview of one), or null. */
export async function currentParty(): Promise<(Party & { members: Member[]; preview?: PreviewAs }) | null> {
  const pv = await previewParty();
  if (pv) return pv;
  if (await accessEnded()) return null;
  const t = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!t) return null;
  const p = await one<Party>(
    `SELECT p.* FROM guest_sessions s JOIN parties p ON p.id = s.party_id WHERE s.token_hash=$1 AND s.expires_at > now()`,
    [sha256(t)],
  );
  return p ? { ...p, members: await membersOf(p.id) } : null;
}

/** First names with any titles, for greetings: "Dr. Adaeze & Chief Tobenna". */
export const firstNames = (members: { first_name: string; title?: string | null }[]) =>
  members.map((m) => [m.title?.trim(), m.first_name].filter(Boolean).join(" ")).join(" & ");
