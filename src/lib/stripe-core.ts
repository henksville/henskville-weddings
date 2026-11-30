// Stripe pieces that need no framework, so they can be unit tested: amount rules,
// request encoding, and webhook signature checking (Stripe's documented HMAC-SHA256 scheme).
import { createHmac, timingSafeEqual } from "node:crypto";

export const GIFT_MIN = 10, GIFT_MAX = 5000; // dollars
export const GIFT_PRESETS = [50, 100, 250, 500];

/** Dollars typed by a guest -> cents, or an error message. */
export function giftCents(raw: string): { cents: number } | { error: string } {
  const s = raw.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return { error: "Please enter an amount in dollars, for example 100." };
  const dollars = Number(s);
  if (dollars < GIFT_MIN) return { error: `The smallest card gift is $${GIFT_MIN}.` };
  if (dollars > GIFT_MAX) return { error: `For gifts over $${GIFT_MAX.toLocaleString()}, please contact the couple about another way to send it.` };
  return { cents: Math.round(dollars * 100) };
}

/** Stripe's API takes nested form fields: a[b][0][c]=... */
export function formEncode(obj: Record<string, unknown>, prefix = ""): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") out.push(...formEncode(v as Record<string, unknown>, key));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}

/** Checks a Stripe-Signature header ("t=...,v1=...") against the raw body. Rejects anything older than 5 minutes. */
export function verifyStripeSignature(payload: string, header: string, secret: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]).filter((p) => p.length === 2)) as Record<string, string>;
  const t = Number(parts.t);
  if (!t || Math.abs(nowSec - t) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  return sigs.some((s) => s.length === expected.length && timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

export const dollars = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
