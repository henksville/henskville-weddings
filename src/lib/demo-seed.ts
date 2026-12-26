// The made-up demo couple and ~25 fictional guests for the two sales demos (Essential and Signature).
// Used by scripts/seed-demo.ts and by demo deployments, which fill themselves when their database is empty
// and are reset every night (src/app/api/cron/demo-reset). Free of framework imports so both can use it.
// All names, emails (@example.test) and phone numbers (555-01xx) are fictional.
import { createHmac } from "node:crypto";
import { encrypt } from "./secure.ts";
import { makeGuestPassword, normaliseGuestPassword, partyLabel } from "./guestcore.ts";
import { DEFAULT_SETTINGS, THEME_PRESETS } from "./settings-core.ts";
import { DEFAULT_CONTENT } from "./content-defaults.ts";
import { MENU_PRESETS, sampleChoice } from "./menu.ts";

type Query = (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;

/**
 * The demos' photos, in public/demo/<variant>/. The couples in them are AI-generated (Meta), not real people:
 * a white wedding for Essential, traditional outfits for Signature.
 */
export function demoPhotos(variant: "essential" | "signature") {
  const pic = (name: string) => `/demo/${variant}/${name}.jpg`;
  const signature = variant === "signature";
  return {
    images: {
      gate: pic("gate"), home: pic("home"), story: pic("story"), storyPhoto: pic("proposal"), celebration: pic("celebration"),
      circle: pic("party"), attire: pic("attire"), stay: pic("stay"), love: pic("love"),
      share: signature ? pic("share") : "", card: signature ? pic("card") : "", pattern: "", // printed cards are Signature only
    },
    galleries: {
      story: ["attire", "stay", "love"].map(pic),
      celebration: ["celebration", "party", "story"].map(pic),
    },
    chapters: signature ? [pic("party"), pic("white")] : [pic("party"), pic("celebration")],
  };
}

const FIRST = ["Amara", "Kwame", "Lena", "Marcus", "Priya", "Diego", "Hana", "Samuel", "Zoe", "Tunde", "Grace", "Omar", "Ivy", "Felix", "Nia", "Leo", "Maya", "Eli", "Sade", "Jonah", "Ruth", "Kofi", "Ana", "Theo", "Bisi"];
const LAST = ["Bello", "Carter", "Diallo", "Evans", "Fofana", "Garcia", "Huang", "Ibe", "Jensen", "Kim", "Lopez", "Mensah", "Nwosu", "Okoro", "Patel", "Quinn", "Reyes", "Silva", "Taylor", "Uche", "Vance", "Wu", "Xavier", "Young", "Zulu"];
const STATUS = ["attending", "attending", "attending", "declined", "pending", "pending"] as const;

/** Guest and visitor data a nightly reset clears. Admin accounts and sign-ins are kept. */
export const DEMO_DATA_TABLES = ["checkins", "guest_uploads", "guest_previews", "gifts", "updates", "messages", "guest_attempts", "guest_sessions", "party_members", "parties", "site_content", "audit_log"];

/**
 * Fills an EMPTY demo database. `key` is the site's TOTP_ENCRYPTION_KEY (guest passwords are derived from it).
 * Returns the guest passwords, for the command-line script to print.
 */
export async function seedDemo(query: Query, variant: "essential" | "signature", key: string): Promise<string[]> {
  const subkey = (label: string) => createHmac("sha256", Buffer.from(key, "base64")).update(label).digest();
  const pwLookup = (pw: string) => createHmac("sha256", subkey("guest-password-lookup")).update(normaliseGuestPassword(pw)).digest("hex");
  const encKey = subkey("guest-password-encryption").toString("base64");

  const menu = MENU_PRESETS.plated3.menu;
  // The two sales demos look different, and match the cards on the business website's demos page.
  const signature = variant === "signature";
  const look = signature
    ? { couple: { names: "Kim & Lee", monogram: "K & L", partner1: "Kimberly Okoro", partner2: "Lee Carter", contact: "Kim or Lee" }, smsProgram: "Kim & Lee Wedding Updates",
        firstEvent: "2027-08-14T14:00:00-04:00", accessEnds: "2027-08-22", when: "August 14–15, 2027", theme: { ...DEFAULT_SETTINGS.theme, direction: "royalBurgundy" as const, preset: "royalBurgundy", ...THEME_PRESETS.royalBurgundy } }
    : {};
  const photos = demoPhotos(variant);
  const theme = { ...(look.theme ?? DEFAULT_SETTINGS.theme), images: photos.images };
  await query("INSERT INTO site_content (key, data, updated_by) VALUES ('settings', $1, 'seed-demo') ON CONFLICT (key) DO NOTHING",
    [JSON.stringify({ ...DEFAULT_SETTINGS, contactEmail: "hello@theodunzesdesigns.com", ...look, theme, menu })]);
  // Kim & Lee marry in August, so their events move to that weekend (same Raleigh venues).
  const day = (d: string) => (signature ? d.replace("Saturday, September 18", "Saturday, August 14").replace("Sunday, September 19", "Sunday, August 15") : d);
  const content = {
    ...DEFAULT_CONTENT,
    venues: DEFAULT_CONTENT.venues.map((v) => ({ ...v, date: day(v.date) })),
    chapters: DEFAULT_CONTENT.chapters.map((c, i) => ({ ...c, image: photos.chapters[i] ?? "" })),
    galleries: photos.galleries,
  };
  await query("INSERT INTO site_content (key, data, updated_by) VALUES ('main', $1, 'seed-demo') ON CONFLICT (key) DO NOTHING", [JSON.stringify(content)]);

  const passwords: string[] = [];
  for (let i = 0; i < 25; i++) {
    const couple = i % 3 !== 2;
    const members = [{ first: FIRST[i], last: LAST[i], title: i % 7 === 0 ? "Dr." : "" }];
    if (couple) members.push({ first: FIRST[(i + 12) % 25], last: LAST[i], title: "" });
    const status = STATUS[i % STATUS.length];
    const pw = makeGuestPassword(members[0].first, members[0].last);
    passwords.push(`${partyLabel(members)}: ${pw} (${status})`);
    const [p] = await query(
      `INSERT INTO parties (label, pw_enc, pw_lookup, status, email, phone, sms_ok, sms_agreed_at, ceremony, rsvp_at, rsvp_by, rsvp_due, rsvp_window)
       VALUES ($1,$2,$3,$4,$5,$6,$7,CASE WHEN $7 THEN now() END,$8, CASE WHEN $4='pending' THEN NULL ELSE now() - ($9 || ' days')::interval END, $10,
               to_char(now()::date + 40, 'YYYY-MM-DD'), 60) RETURNING id`,
      [partyLabel(members), encrypt(pw, encKey), pwLookup(pw), status, `${members[0].first.toLowerCase()}@example.test`,
        `+1816555${String(100 + i).padStart(4, "0")}`, i % 2 === 0 && status === "attending", i % 4 !== 3, String(i % 20), status === "pending" ? null : `${members[0].first} ${members[0].last}`]);
    for (const [k, m] of members.entries()) {
      await query("INSERT INTO party_members (party_id, position, first_name, last_name, title, menu) VALUES ($1,$2,$3,$4,$5,$6)",
        [p.id, k, m.first, m.last, m.title, status === "attending" ? JSON.stringify(sampleChoice(menu)) : null]);
    }
  }
  // The guest prospects sign in as on the demos page: always waiting for a reply, with a fixed password.
  const demoGuest = signature ? { first: "Kwame", last: "Carter", partner: "Zoe", pw: "KWACART-DEMO" } : { first: "Ama", last: "Bello", partner: "Kofi", pw: "AMABELL-DEMO" };
  const [dg] = await query(
    "INSERT INTO parties (label, pw_enc, pw_lookup, status, email, sms_ok, ceremony) VALUES ($1,$2,$3,'pending',$4,false,true) RETURNING id",
    [`${demoGuest.first} & ${demoGuest.partner} ${demoGuest.last}`, encrypt(demoGuest.pw, encKey), pwLookup(demoGuest.pw), "demo.guest@example.test"]);
  await query("INSERT INTO party_members (party_id, position, first_name, last_name) VALUES ($1,0,$2,$4), ($1,1,$3,$4)", [dg.id, demoGuest.first, demoGuest.partner, demoGuest.last]);
  passwords.unshift(`DEMO GUEST ${demoGuest.first} & ${demoGuest.partner} ${demoGuest.last}: ${demoGuest.pw} (pending)`);

  await query(`INSERT INTO gifts (from_label, session_id, amount_cents, note, status, test_mode, paid_at) VALUES ('Amara & Hana Bello', 'cs_demo_1', 15000, 'Congratulations!', 'paid', true, now())`);
  return passwords;
}
