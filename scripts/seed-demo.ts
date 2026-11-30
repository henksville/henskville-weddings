// Fills an EMPTY database (see src/lib/demo-seed.ts) with the fictional demo couple and ~25 made-up guests, so the demo site and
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
import { SCHEMA } from "../src/lib/schema.ts";
import { seedDemo } from "../src/lib/demo-seed.ts";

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

const totpKey = () => process.env.TOTP_ENCRYPTION_KEY || (process.env.DATABASE_URL ? "" : Buffer.alloc(32, 7).toString("base64"));

async function main() {
  if (process.env.DATABASE_URL && !process.env.TOTP_ENCRYPTION_KEY) throw new Error("Set TOTP_ENCRYPTION_KEY to the demo deployment's value, or guest passwords won't work.");
  const db = await connect();
  try {
    await db.exec(SCHEMA);
    const [{ n }] = await db.query("SELECT count(*)::int AS n FROM parties");
    if (Number(n) > 0) throw new Error(`This database already has ${n} guest parties. The demo seed only runs on an empty database.`);
    // Mark it filled, so a demo deployment starting at the same time doesn't fill it again.
    await db.query("INSERT INTO site_content (key, data, updated_by) VALUES ('demo_seeded', '{}', 'seed-demo') ON CONFLICT (key) DO NOTHING");
    const passwords = await seedDemo(db.query, process.env.DEMO_VARIANT === "signature" ? "signature" : "essential", totpKey());
    console.log("Demo guests added. Sign in on the guest site with any of these passwords:\n" + passwords.join("\n"));
  } finally {
    await db.close();
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
