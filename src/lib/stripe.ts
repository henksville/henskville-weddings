import "server-only";
import { formEncode } from "./stripe-core";

export const stripeReady = () => !!process.env.STRIPE_SECRET_KEY?.trim();
export const stripeTestMode = () => /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY?.trim() ?? "");

/** Minimal Stripe API call (no SDK). Returns the parsed JSON or throws with Stripe's message. */
export async function stripe<T = Record<string, unknown>>(method: "GET" | "POST", path: string, params: Record<string, unknown> = {}): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("Stripe is not connected yet.");
  const body = formEncode(params).join("&");
  const url = `https://api.stripe.com/v1/${path}${method === "GET" && body ? `?${body}` : ""}`;
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": "2024-06-20" },
    body: method === "POST" ? body : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: { message?: string; type?: string } };
  if (!res.ok) {
    console.error(`[stripe] ${method} ${path} -> ${res.status}: ${data.error?.message ?? ""}`);
    throw new Error(data.error?.message ?? `Stripe error ${res.status}`);
  }
  return data as T;
}
