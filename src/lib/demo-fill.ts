import "server-only";
import { DEMO_DATA_TABLES, seedDemo } from "./demo-seed";

// Sales demo deployments only (DEMO_MODE=1). Client sites never set DEMO_MODE, so none of this runs there.
type Query = (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;

const isDemo = () => process.env.DEMO_MODE === "1";
const variant = () => (process.env.DEMO_VARIANT === "signature" || process.env.HSK_PACKAGE === "full" ? "signature" : "essential");

function key() {
  const k = process.env.TOTP_ENCRYPTION_KEY;
  if (k) return k;
  if (process.env.NODE_ENV === "production") throw new Error("TOTP_ENCRYPTION_KEY is not set.");
  return Buffer.alloc(32, 7).toString("base64"); // local development only, same as mfa.ts
}

/**
 * Fills the demo couple and guests the first time a demo database is used. Only one server instance wins
 * the 'demo_seeded' marker, so starting several at once can't fill it twice.
 */
export async function fillDemoIfEmpty(query: Query) {
  if (!isDemo()) return;
  const won = await query("INSERT INTO site_content (key, data, updated_by) VALUES ('demo_seeded', '{}', 'demo') ON CONFLICT (key) DO NOTHING RETURNING key");
  if (!won.length) return;
  const [{ n }] = await query("SELECT count(*)::int AS n FROM parties");
  if (Number(n) > 0) return; // filled already (e.g. by scripts/seed-demo.ts)
  try {
    await seedDemo(query, variant(), key());
    console.log(`Demo filled with the ${variant()} couple.`);
  } catch (e) {
    await query("DELETE FROM site_content WHERE key='demo_seeded'"); // try again on the next request
    throw e;
  }
}

/** Nightly: clears everything visitors did (RSVPs, guest changes, activity) and fills the demo again. */
export async function resetDemo(query: Query) {
  if (!isDemo()) throw new Error("Not a demo.");
  for (const t of DEMO_DATA_TABLES) await query(`DELETE FROM ${t}`);
  await fillDemoIfEmpty(query);
}
