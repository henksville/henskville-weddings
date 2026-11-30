import { verifyStripeSignature } from "@/lib/stripe-core";
import { applySession } from "@/lib/gifts";
import { featureMissing } from "@/lib/features";

// Stripe calls this when a gift payment completes, fails or expires. The signature proves it came from Stripe.
export async function POST(req: Request) {
  const missing = featureMissing("gifts");
  if (missing) return missing;
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const payload = await req.text();
  if (!secret || !verifyStripeSignature(payload, req.headers.get("stripe-signature") ?? "", secret)) {
    return new Response("Invalid signature", { status: 400 });
  }
  const event = JSON.parse(payload) as { type: string; data: { object: { id: string; object: string } } };
  if (event.data?.object?.object === "checkout.session") {
    await applySession(event.type, event.data.object);
  }
  return Response.json({ received: true });
}
