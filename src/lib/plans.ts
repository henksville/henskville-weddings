// What each package includes. The package is set per client deployment by Henskville in the
// environment (HSK_PACKAGE, HSK_ADDONS), so a couple can't switch features on from their admin.
// Pure, so tests can check the rules; pass env explicitly there.

export const FEATURES = {
  menu: "Guests choose their meal when they reply",
  autoReminders: "Automatic RSVP reminders",
  sms: "Text messages",
  gifts: "Card and bank gifts (Stripe)",
  uploads: "Guest photo and video sharing",
  cards: "Printed invitation cards, with mailing addresses on the RSVP",
  viewAsGuest: "View the site as a guest",
  checkin: "Wedding-day QR check-in at the door",
} as const;
export type Feature = keyof typeof FEATURES;
export type Package = "limited" | "full";

/** Paid extras on any package, never included automatically (switched on with HSK_ADDONS). */
export const ADDON_ONLY: readonly Feature[] = ["uploads"];

export const PACKAGES: Record<Package, { label: string; features: Feature[] }> = {
  limited: { label: "Essential", features: [] },
  full: { label: "Signature", features: (Object.keys(FEATURES) as Feature[]).filter((f) => !ADDON_ONLY.includes(f)) },
};

type Env = Record<string, string | undefined>;

export function packageOf(env: Env = process.env): Package {
  return env.HSK_PACKAGE === "full" ? "full" : "limited";
}

export function featuresOf(env: Env = process.env): Set<Feature> {
  const set = new Set<Feature>(PACKAGES[packageOf(env)].features);
  for (const a of (env.HSK_ADDONS || "").split(",").map((x) => x.trim())) if (a in FEATURES) set.add(a as Feature);
  return set;
}

export const hasFeature = (f: Feature, env: Env = process.env) => featuresOf(env).has(f);
