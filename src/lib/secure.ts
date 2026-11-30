// Small crypto helpers: random codes and tokens, one-way hashing, and encryption at rest.
// Free of framework imports so it can be unit tested directly.
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export const newToken = () => randomBytes(32).toString("base64url");

export const sixDigitCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

/** Recovery codes look like 7KQ4-M9XD: no 0/O/1/I to avoid misreading. */
export function recoveryCode(): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 8; i++) s += a[randomInt(0, a.length)];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

export const normaliseRecovery = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** AES-256-GCM. keyB64 must decode to 32 bytes. Output: iv.tag.ciphertext (base64url). */
export function encrypt(plain: string, keyB64: string): string {
  const key = Buffer.from(keyB64, "base64");
  if (key.length !== 32) throw new Error("Encryption key must be 32 bytes (base64).");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}

export function decrypt(blob: string, keyB64: string): string {
  const key = Buffer.from(keyB64, "base64");
  const [iv, tag, enc] = blob.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}
