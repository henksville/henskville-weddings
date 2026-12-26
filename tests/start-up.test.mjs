import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { SCHEMA } from "../src/lib/schema.ts";
import { isClash, runSetUp, statements } from "../src/lib/start-up.ts";

const noWait = async () => {};

test("two servers starting at once both finish the real set-up script", async () => {
  const db = new PGlite();
  const list = statements(SCHEMA);
  for (const s of list) await db.query(s); // the site already exists; this is an update going out
  // Both servers take strict turns, one statement each, so both remove a rule before either adds it back.
  let clashes = 0;
  const script = async () => {
    try { for (const s of list) await db.query(s); }
    catch (e) { clashes++; throw e; }
  };
  const results = await Promise.allSettled([script(), script()]);
  assert.equal(results.filter((r) => r.status === "rejected").length, 1, "without a retry one server fails");
  assert.ok(isClash(results.find((r) => r.status === "rejected").reason));

  clashes = 0;
  await Promise.all([runSetUp(script), runSetUp(script)]);
  assert.ok(clashes >= 1, "the clash really happened and was recovered from");
  const { rows } = await db.query("SELECT count(*)::int AS n FROM pg_constraint WHERE conname = 'messages_kind_check'");
  assert.equal(rows[0].n, 1);
  await db.close();
});

test("a real problem is reported at once, not retried", async () => {
  let runs = 0;
  await assert.rejects(runSetUp(async () => { runs++; throw Object.assign(new Error("syntax error"), { code: "42601" }); }, noWait), /syntax/);
  assert.equal(runs, 1);
});

test("a clash that never clears is reported after five tries", async () => {
  let runs = 0;
  await assert.rejects(runSetUp(async () => { runs++; throw Object.assign(new Error("already exists"), { code: "42710" }); }, noWait), /already exists/);
  assert.equal(runs, 5);
});

test("only start-up clashes count as clashes", () => {
  assert.ok(isClash({ code: "XX000", message: "tuple concurrently updated" }));
  for (const e of [{ code: "XX000", message: "disk full" }, { code: "28P01" }, new Error("fetch failed"), null, undefined]) assert.equal(isClash(e), false);
});
