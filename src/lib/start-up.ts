// Runs the table set-up script when a server starts. Two servers often start at the same moment (right after an update,
// for example). Both run the script, one statement at a time, and one can fail because the other got there first.
// Every statement is safe to repeat, so the one that lost simply waits a moment and runs the script again.

const CLASHES = new Set([
  "23505", // the same row or name was added twice
  "42P07", // table or index already exists
  "42701", // column already exists
  "42710", // rule (constraint) already exists
  "42704", // rule was already removed
  "40P01", // both were waiting for each other
]);

export function isClash(e: unknown) {
  const { code, message } = (e ?? {}) as { code?: string; message?: string };
  return CLASHES.has(code ?? "") || (code === "XX000" && /concurrently (updated|deleted)/.test(message ?? ""));
}

/** Neon's HTTP driver runs one statement per call, so the script is split where a line ends in ";". */
export const statements = (script: string) => script.split(/;\s*$/m).map((s) => s.trim()).filter(Boolean);

const pause = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Runs the script, trying again after a clash. The wait is random so two servers don't clash in step again. */
export async function runSetUp(run: () => Promise<void>, wait = pause, tries = 5) {
  for (let n = 1; ; n++) {
    try { return await run(); }
    catch (e) {
      if (n >= tries || !isClash(e)) throw e;
      await wait(150 * n + Math.random() * 300);
    }
  }
}
