// Fills an EMPTY database with the fictional demo couple and ~25 made-up guests, so the demo site and
// admin look alive in sales calls. Never run it against a client's database: it stops if any guests exist.
//
//   Local (embedded database in .data/, stop `npm run dev` first):
//     node --experimental-strip-types scripts/seed-demo.ts
//   The two sales demos (scripts/demo.mjs runs this for you):
//     DEMO_VARIANT=essential|signature LOCAL_DATA_DIR=.data/demo-essential node --experimental-strip-types scripts/seed-demo.ts
//   Demo deployment (Neon):
//     DATABASE_URL=... TOTP_ENCRYPTION_KEY=... node --experimental-strip-types scripts/seed-demo.ts
//
// All names, emails (@example.test) and phone numbers (555-01xx) are fictional.
import { createHmac } from "node:crypto";
import { SCHEMA } from "../src/lib/schema.ts";
import { encrypt } from "../src/lib/secure.ts";
import { makeGuestPassword, normaliseGuestPassword, partyLabel } from "../src/lib/guestcore.ts";
import { DEFAULT_SETTINGS, THEME_PRESETS } from "../src/lib/settings-core.ts";
import { DEFAULT_CONTENT } from "../src/lib/content-defaults.ts";
import { MENU_PRESETS, sampleChoice } from "../src/lib/menu.ts";

type Run = { query: (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>; exec: (sql: string) => Promise<void>; close: () => Promise<void> };

async function connect(): Promise<Run> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    return {
      query: async (t, p = []) => (await sql.query(t, p)) as Record<string, unknown>[],
      exec: async (t) => { for (const s of t.split(/;\s*$/m).map((x) => x.trim()).filter(Boolean)) await sql.query(s); },
      close: async () => {},
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { mkdirSync } = await import("node:fs");
  const dir = (process.env.LOCAL_DATA_DIR || "./.data").replace(/\/$/, "");
  mkdirSync(dir, { recursive: true });
  const db = new PGlite(`${dir}/pglite`);
  return { query: async (t, p = []) => (await db.query<Record<string, unknown>>(t, p)).rows, exec: async (t) => { await db.exec(t); }, close: () => db.close() };
}

// Same derivation as src/lib/guests.ts, so the site can read the passwords this script stores.
const totpKey = () => process.env.TOTP_ENCRYPTION_KEY || (process.env.DATABASE_URL ? "" : Buffer.alloc(32, 7).toString("base64"));
const subkey = (label: string) => createHmac("sha256", Buffer.from(totpKey(), "base64")).update(label).digest();
const pwLookup = (pw: string) => createHmac("sha256", subkey("guest-password-lookup")).update(normaliseGuestPassword(pw)).digest("hex");
const encKey = () => subkey("guest-password-encryption").toString("base64");

const FIRST = ["Amara", "Kwame", "Lena", "Marcus", "Priya", "Diego", "Hana", "Samuel", "Zoe", "Tunde", "Grace", "Omar", "Ivy", "Felix", "Nia", "Leo", "Maya", "Eli", "Sade", "Jonah", "Ruth", "Kofi", "Ana", "Theo", "Bisi"];
const LAST = ["Bello", "Carter", "Diallo", "Evans", "Fofana", "Garcia", "Huang", "Ibe", "Jensen", "Kim", "Lopez", "Mensah", "Nwosu", "Okoro", "Patel", "Quinn", "Reyes", "Silva", "Taylor", "Uche", "Vance", "Wu", "Xavier", "Young", "Zulu"];
const STATUS = ["attending", "attending", "attending", "declined", "pending", "pending"] as const;

async function main() {
  if (process.env.DATABASE_URL && !process.env.TOTP_ENCRYPTION_KEY) throw new Error("Set TOTP_ENCRYPTION_KEY to the demo deployment's value, or guest passwords won't work.");
  const db = await connect();
  try {
    await db.exec(SCHEMA);
    const [{ n }] = await db.query("SELECT count(*)::int AS n FROM parties");
    if (Number(n) > 0) throw new Error(`This database already has ${n} guest parties. The demo seed only runs on an empty database.`);

    const menu = MENU_PRESETS.plated3.menu;
    // The two sales demos look different, and match the cards on the business website's demos page.
    const signature = process.env.DEMO_VARIANT === "signature";
    const look = signature
      ? { couple: { names: "Kim & Lee", monogram: "K & L", partner1: "Kimberly Okoro", partner2: "Lee Carter", contact: "Kim or Lee" }, smsProgram: "Kim & Lee Wedding Updates",
          firstEvent: "2027-08-14T14:00:00-04:00", accessEnds: "2027-08-22", when: "August 14–15, 2027", theme: { ...DEFAULT_SETTINGS.theme, preset: "sageBlush", ...THEME_PRESETS.sageBlush } }
      : {};
    await db.query("INSERT INTO site_content (key, data, updated_by) VALUES ('settings', $1, 'seed-demo') ON CONFLICT (key) DO NOTHING",
      [JSON.stringify({ ...DEFAULT_SETTINGS, ...look, menu })]);
    if (signature) {
      // Kim & Lee marry in August, so their events move to that weekend (same Raleigh venues).
      const day = (d: string) => d.replace("Saturday, September 18", "Saturday, August 14").replace("Sunday, September 19", "Sunday, August 15");
      const content = { ...DEFAULT_CONTENT, venues: DEFAULT_CONTENT.venues.map((v) => ({ ...v, date: day(v.date) })) };
      await db.query("INSERT INTO site_content (key, data, updated_by) VALUES ('main', $1, 'seed-demo') ON CONFLICT (key) DO NOTHING", [JSON.stringify(content)]);
    }

    const passwords: string[] = [];
    for (let i = 0; i < 25; i++) {
      const couple = i % 3 !== 2;
      const members = [{ first: FIRST[i], last: LAST[i], title: i % 7 === 0 ? "Dr." : "" }];
      if (couple) members.push({ first: FIRST[(i + 12) % 25], last: LAST[i], title: "" });
      const status = STATUS[i % STATUS.length];
      const pw = makeGuestPassword(members[0].first, members[0].last);
      passwords.push(`${partyLabel(members)}: ${pw} (${status})`);
      const [p] = await db.query(
        `INSERT INTO parties (label, pw_enc, pw_lookup, status, email, phone, sms_ok, ceremony, rsvp_at, rsvp_by, rsvp_due, rsvp_window)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8, CASE WHEN $4='pending' THEN NULL ELSE now() - ($9 || ' days')::interval END, $10,
                 to_char(now()::date + 40, 'YYYY-MM-DD'), 60) RETURNING id`,
        [partyLabel(members), encrypt(pw, encKey()), pwLookup(pw), status, `${members[0].first.toLowerCase()}@example.test`,
          `+1816555${String(100 + i).padStart(4, "0")}`, i % 2 === 0, i % 4 !== 3, String(i % 20), status === "pending" ? null : `${members[0].first} ${members[0].last}`]);
      for (const [k, m] of members.entries()) {
        await db.query("INSERT INTO party_members (party_id, position, first_name, last_name, title, menu) VALUES ($1,$2,$3,$4,$5,$6)",
          [p.id, k, m.first, m.last, m.title, status === "attending" ? JSON.stringify(sampleChoice(menu)) : null]);
      }
    }
    // The guest prospects sign in as on the demos page: always waiting for a reply, with a fixed password.
    const demoGuest = signature ? { first: "Kwame", last: "Carter", partner: "Zoe", pw: "KWACART-DEMO" } : { first: "Ama", last: "Bello", partner: "Kofi", pw: "AMABELL-DEMO" };
    const [dg] = await db.query(
      "INSERT INTO parties (label, pw_enc, pw_lookup, status, email, sms_ok, ceremony) VALUES ($1,$2,$3,'pending',$4,false,true) RETURNING id",
      [`${demoGuest.first} & ${demoGuest.partner} ${demoGuest.last}`, encrypt(demoGuest.pw, encKey()), pwLookup(demoGuest.pw), "demo.guest@example.test"]);
    await db.query("INSERT INTO party_members (party_id, position, first_name, last_name) VALUES ($1,0,$2,$4), ($1,1,$3,$4)", [dg.id, demoGuest.first, demoGuest.partner, demoGuest.last]);
    passwords.unshift(`DEMO GUEST ${demoGuest.first} & ${demoGuest.partner} ${demoGuest.last}: ${demoGuest.pw} (pending)`);

    await db.query(`INSERT INTO gifts (from_label, session_id, amount_cents, note, status, test_mode, paid_at) VALUES ('Amara & Hana Bello', 'cs_demo_1', 15000, 'Congratulations!', 'paid', true, now())`);
    console.log("Demo guests added. Sign in on the guest site with any of these passwords:\n" + passwords.join("\n"));
  } finally {
    await db.close();
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
