// Wedding-day QR check-in (add-on). Pure: the entry codes and the door rules, shared by the pages and the tests.
//
// Each invitation (party) has one entry code: "<partyId>.<sig>", where sig is an HMAC of the party id and its
// code version, keyed by the site's secret. Nothing secret is stored; admins can re-issue a code (version + 1),
// which makes the old one stop working. A code works once per event for each person in the party.
import { createHmac, timingSafeEqual } from "node:crypto";

const SIG_LEN = 22; // 132 bits of base64url

function sig(partyId: string, version: number, keyB64: string) {
  const sub = createHmac("sha256", Buffer.from(keyB64, "base64")).update("entry-code").digest();
  return createHmac("sha256", sub).update(`${partyId}:${version}`).digest("base64url").slice(0, SIG_LEN);
}

export const entryCode = (partyId: string, version: number, keyB64: string) => `${partyId}.${sig(partyId, version, keyB64)}`;

/** The party a code is for, and whether it's that party's current code. Null if the code is malformed or forged. */
export function readEntryCode(code: string, currentVersion: (partyId: string) => number | null, keyB64: string): { partyId: string; current: boolean } | null {
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{22})$/i.exec(code.trim());
  if (!m) return null;
  const [, partyId, given] = m;
  const version = currentVersion(partyId);
  if (version === null) return null;
  const same = (v: number) => { const a = Buffer.from(sig(partyId, v, keyB64)), b = Buffer.from(given); return a.length === b.length && timingSafeEqual(a, b); };
  if (same(version)) return { partyId, current: true };
  // An earlier version: a genuine code that has been replaced (re-issued).
  for (let v = version - 1; v >= 1 && v >= version - 20; v--) if (same(v)) return { partyId, current: false };
  return null;
}

export type CheckinEvent = { id: string; title: string; date: string; time: string; restricted: boolean };
export type CheckinPerson = { id: string; name: string };
export type CheckinRecord = { member_id: string; event_id: string; checked_in_at: string; by_email: string | null };
export type Warning = { kind: "declined" | "pending" | "notOnList" | "replaced" | "allIn"; text: string };

/** What the door sees for one party at one event: warnings in red, and who is (or isn't yet) checked in. */
export function checkinVerdict(a: {
  status: "pending" | "attending" | "declined"; onList: boolean; current: boolean; listName: string;
  event: CheckinEvent; people: CheckinPerson[]; checkins: CheckinRecord[]; when: (iso: string) => string;
}) {
  const here = a.checkins.filter((c) => c.event_id === a.event.id);
  const people = a.people.map((p) => {
    const c = here.find((x) => x.member_id === p.id);
    return { ...p, inAt: c ? a.when(c.checked_in_at) : null, inBy: c?.by_email ?? null };
  });
  const warnings: Warning[] = [];
  if (!a.current) warnings.push({ kind: "replaced", text: "This code was replaced by a newer one. Check their ID or ask the couple before letting them in." });
  if (a.status === "declined") warnings.push({ kind: "declined", text: "This party said they cannot attend." });
  if (a.status === "pending") warnings.push({ kind: "pending", text: "This party never replied to the invitation." });
  if (a.event.restricted && !a.onList) warnings.push({ kind: "notOnList", text: `Not on the ${a.listName || "invitation"} list for ${a.event.title}.` });
  const waiting = people.filter((p) => !p.inAt);
  if (people.length && !waiting.length) {
    const last = here.reduce((x, y) => (x.checked_in_at > y.checked_in_at ? x : y));
    warnings.push({ kind: "allIn", text: `Already used for ${a.event.title}: everyone checked in at ${a.when(last.checked_in_at)}${last.by_email ? ` by ${last.by_email}` : ""}.` });
  }
  return { ok: warnings.length === 0, warnings, people, waiting: waiting.length };
}

/** The events staff can check guests in to: the site's events, in order. */
export const checkinEvents = (venues: { id: string; title: string; date: string; time: string; restricted?: boolean }[]): CheckinEvent[] =>
  venues.filter((v) => v.id && v.title).map((v) => ({ id: v.id, title: v.title, date: v.date, time: v.time, restricted: !!v.restricted }));
