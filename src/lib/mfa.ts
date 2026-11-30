import "server-only";
import { q, one } from "./db";
import { decrypt, encrypt } from "./secure";
import { newTotpSecret } from "./totp";

export function totpKey(): string {
  const k = process.env.TOTP_ENCRYPTION_KEY;
  if (k) return k;
  if (process.env.NODE_ENV === "production") throw new Error("TOTP_ENCRYPTION_KEY is not set.");
  return Buffer.alloc(32, 7).toString("base64"); // local development only
}

/** Creates (or reuses) the not-yet-confirmed authenticator secret shown on the setup page. */
export async function pendingSecret(adminId: string): Promise<string> {
  const row = await one<{ totp_pending_enc: string | null }>("SELECT totp_pending_enc FROM admins WHERE id=$1", [adminId]);
  if (row?.totp_pending_enc) return decrypt(row.totp_pending_enc, totpKey());
  const s = newTotpSecret();
  await q("UPDATE admins SET totp_pending_enc=$2 WHERE id=$1", [adminId, encrypt(s, totpKey())]);
  return s;
}
