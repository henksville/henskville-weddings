import "server-only";
import { notFound } from "next/navigation";
import { hasFeature, type Feature } from "./plans";

/** Pages and server actions for a feature outside the client's package behave as if they don't exist. */
export function requireFeature(f: Feature) {
  if (!hasFeature(f)) notFound();
}

/** Route handlers: a plain 404 response when the feature is outside the package, otherwise null. */
export const featureMissing = (f: Feature) => (hasFeature(f) ? null : new Response("Not found", { status: 404 }));

/** What the guest admin forms need to know about this client. */
export async function guestOpts() {
  const { getSettings } = await import("./settings");
  const s = await getSettings();
  return { listName: s.restricted.enabled ? s.restricted.name : null, sms: hasFeature("sms"), cards: hasFeature("cards") };
}
