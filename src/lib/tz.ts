// The wedding's time zone. One value per client deployment, set by the setup script (NEXT_PUBLIC_ so it
// also reaches the browser). Deadlines, reminder hours and every date shown in the admin use it.
export const TZ = process.env.NEXT_PUBLIC_SITE_TZ || "America/Chicago";

/** Short name of the time zone for guests, e.g. "Central". */
export const TZ_LABEL: Record<string, string> = {
  "America/New_York": "Eastern", "America/Chicago": "Central", "America/Denver": "Mountain",
  "America/Phoenix": "Arizona", "America/Los_Angeles": "Pacific", "America/Anchorage": "Alaska", "Pacific/Honolulu": "Hawaii",
};
export const tzLabel = () => TZ_LABEL[TZ] ?? TZ.split("/").pop()!.replace(/_/g, " ");
