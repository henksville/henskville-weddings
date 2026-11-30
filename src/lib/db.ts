import "server-only";
import { neon } from "@neondatabase/serverless";
import { SCHEMA } from "./schema";
import { LOCAL_DATA_DIR } from "./local";
import { fillDemoIfEmpty } from "./demo-fill";

type Row = Record<string, unknown>;
type Runner = { query: (text: string, params?: unknown[]) => Promise<Row[]>; exec: (text: string) => Promise<void> };

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;

// Kept on globalThis so every part of the app (pages, actions, route handlers) shares one connection;
// locally this matters because each would otherwise open its own copy of the embedded database.
const g = globalThis as unknown as { __ahdb?: { runner: Promise<Runner> | null; ready: Promise<void> | null } };
const state = (g.__ahdb ??= { runner: null, ready: null });

async function makeRunner(): Promise<Runner> {
  if (url) {
    const sql = neon(url);
    return {
      query: async (text, params = []) => (await sql.query(text, params)) as Row[],
      // Neon's HTTP driver runs one statement per call, so split the schema script.
      exec: async (text) => {
        for (const stmt of text.split(/;\s*$/m).map((s) => s.trim()).filter(Boolean)) await sql.query(stmt);
      },
    };
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL is not set. Connect the Neon database to this project in Vercel.");
  }
  // Local development without a database: an embedded Postgres saved in .data/ (git-ignored).
  const { PGlite } = await import("@electric-sql/pglite");
  const { mkdirSync } = await import("node:fs");
  mkdirSync(LOCAL_DATA_DIR, { recursive: true });
  const db = new PGlite(`${LOCAL_DATA_DIR}/pglite`);
  return {
    query: async (text, params = []) => (await db.query<Row>(text, params)).rows,
    exec: async (text) => { await db.exec(text); },
  };
}

/**
 * Creates the tables (and fills a sales demo). Two servers starting at once can both try to create the same
 * table and one gets "already exists"; the tables are there by then, so it simply runs the script again.
 */
async function setUp(r: Runner) {
  try { await r.exec(SCHEMA); }
  catch (e) {
    const code = (e as { code?: string }).code;
    if (code !== "23505" && code !== "42P07") throw e;
    await new Promise((ok) => setTimeout(ok, 300));
    await r.exec(SCHEMA);
  }
  await fillDemoIfEmpty(r.query);
}

/** Run a parameterised query ($1, $2 ...) and return the rows. Creates tables on first use. */
export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  try {
    state.runner ??= makeRunner();
    const r = await state.runner;
    state.ready ??= setUp(r);
    await state.ready;
  } catch (e) {
    state.runner = null; state.ready = null; // retry on the next request instead of staying broken
    throw e;
  }
  const r = await state.runner!;
  return (await r.query(text, params)) as T[];
}

export async function one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  return (await q<T>(text, params))[0] ?? null;
}
