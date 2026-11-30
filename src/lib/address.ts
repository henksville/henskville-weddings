// Client-safe: used by the RSVP form in the browser and by the server.
// ---------- Mailing addresses for printed invitation cards ----------
export type MailAddress = { line1: string; line2: string; city: string; state: string; zip: string; country: string };
export const BLANK_ADDRESS: MailAddress = { line1: "", line2: "", city: "", state: "", zip: "", country: "United States" };
const isUS = (c: string) => !c.trim() || /^(us|usa|u\.s\.a?\.?|united states( of america)?)$/i.test(c.trim());

/** One address as stored in parties.address: street, optional unit, "City, ST ZIP", then the country if not the US. */
export function formatAddress(a: MailAddress): string {
  const cityLine = [a.city.trim(), [a.state.trim(), a.zip.trim()].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return [a.line1.trim(), a.line2.trim(), cityLine, isUS(a.country) ? "" : a.country.trim()].filter(Boolean).join("\n");
}

/** Best-effort split of a stored or imported address (new lines or commas) back into fields, so guests only correct it. */
export function parseAddress(raw: string | null | undefined): MailAddress {
  const parts = String(raw ?? "").split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean);
  const a: MailAddress = { ...BLANK_ADDRESS };
  if (!parts.length) return a;
  if (parts.length > 1 && !/\d/.test(parts[parts.length - 1]) && /^[A-Za-z .'-]{4,}$/.test(parts[parts.length - 1]) && !/^[A-Z]{2}$/.test(parts[parts.length - 1])
      && /\d/.test(parts[parts.length - 2] ?? "")) a.country = parts.pop()!;
  const last = parts[parts.length - 1];
  const sz = last.match(/^([A-Za-z][A-Za-z .]*?)\s+(\d{5}(?:-\d{4})?|[A-Za-z0-9]{2,4}\s?[A-Za-z0-9]{3})$/);
  if (sz && parts.length >= 2) { parts.pop(); a.state = sz[1].trim(); a.zip = sz[2]; }
  else if (/^\d{5}(-\d{4})?$/.test(last) && parts.length >= 2) { parts.pop(); a.zip = last; if (/^[A-Za-z]{2}$/.test(parts[parts.length - 1] ?? "")) a.state = parts.pop()!; }
  if (parts.length >= 2) a.city = parts.pop()!;
  a.line1 = parts.shift() ?? "";
  a.line2 = parts.join(", ");
  return a;
}

export function cleanAddress(x: Partial<Record<keyof MailAddress, unknown>> | null | undefined): MailAddress {
  const s = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  return { line1: s(x?.line1, 120), line2: s(x?.line2, 120), city: s(x?.city, 80), state: s(x?.state, 60), zip: s(x?.zip, 20), country: s(x?.country, 60) || "United States" };
}

export function addressError(a: MailAddress): string | null {
  if (!a.line1) return "Please enter your street address.";
  if (!a.city) return "Please enter your city.";
  if (isUS(a.country)) {
    if (!a.state) return "Please enter your state.";
    if (!/^\d{5}(-\d{4})?$/.test(a.zip)) return "Please enter a 5-digit ZIP code.";
  }
  return null;
}
