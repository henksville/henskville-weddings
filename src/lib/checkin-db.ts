import "server-only";
import { cookies } from "next/headers";
import { q, one } from "./db";
import { totpKey } from "./mfa";
import { getContent } from "./content";
import { getSettings, siteUrl } from "./settings";
import { TZ } from "./tz";
import { COOKIE_PREFIX } from "./local";
import { checkinEvents, checkinVerdict, entryCode, readEntryCode, type CheckinRecord } from "./checkin";

// The database side of the QR check-in add-on: codes for parties, who is checked in where, and the door's event.

export const EVENT_COOKIE = `${COOKIE_PREFIX}_checkin_event`;
export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

export async function eventsOfSite() {
  return checkinEvents((await getContent()).venues);
}

/** The event this device is checking in (chosen on /admin/checkin), or the first event. */
export async function currentEvent() {
  const events = await eventsOfSite();
  const id = (await cookies()).get(EVENT_COOKIE)?.value;
  return { events, event: events.find((e) => e.id === id) ?? events[0] ?? null };
}

/** A party's current entry code and its pass link. */
export async function codeFor(partyId: string) {
  const r = await one<{ entry_version: number }>("SELECT entry_version FROM parties WHERE id=$1", [partyId]);
  if (!r) return null;
  const code = entryCode(partyId, r.entry_version, totpKey());
  return { code, passUrl: `${await siteUrl()}/pass/${code}`, scanUrl: `${await siteUrl()}/admin/checkin/${code}` };
}

/** Same as codeFor but for many parties at once (for emails). */
export function codeOf(partyId: string, version: number) {
  return entryCode(partyId, version, totpKey());
}

/** Reads a scanned code: the party it belongs to and whether it's the party's current code. */
export async function partyOfCode(code: string) {
  const id = /^([0-9a-f-]{36})\./i.exec(code)?.[1];
  if (!id) return null;
  const p = await one<{ entry_version: number }>("SELECT entry_version FROM parties WHERE id=$1", [id]);
  return readEntryCode(code, () => (p ? p.entry_version : null), totpKey());
}

/** Everything the door page shows for a party at an event. */
export async function doorView(partyId: string, current: boolean, eventId: string | null) {
  const party = await one<{ id: string; label: string; status: "pending" | "attending" | "declined"; ceremony: boolean; guest_note: string | null }>(
    "SELECT id, label, status, ceremony, guest_note FROM parties WHERE id=$1", [partyId]);
  if (!party) return null;
  const members = await q<{ id: string; title: string; first_name: string; last_name: string }>("SELECT id, title, first_name, last_name FROM party_members WHERE party_id=$1 ORDER BY position", [partyId]);
  const checkins = await q<CheckinRecord & { checked_in_at: string }>("SELECT member_id, event_id, checked_in_at::text AS checked_in_at, by_email FROM checkins WHERE party_id=$1", [partyId]);
  const s = await getSettings();
  const events = await eventsOfSite();
  const event = events.find((e) => e.id === eventId) ?? events[0] ?? null;
  if (!event) return { party, members, event: null, events, verdict: null };
  const verdict = checkinVerdict({
    status: party.status, onList: !s.restricted.enabled || party.ceremony, current, listName: s.restricted.name, event,
    people: members.map((m) => ({ id: m.id, name: [m.title, m.first_name, m.last_name].filter(Boolean).join(" ") })), checkins, when: timeOf,
  });
  return { party, members, event, events, verdict };
}

/** Checks people in. Each person counts once per event, even if two phones scan at the same moment. */
export async function checkIn(partyId: string, memberIds: string[], eventId: string, by: string) {
  const valid = await q<{ id: string }>("SELECT id FROM party_members WHERE party_id=$1", [partyId]);
  const ids = memberIds.filter((m) => valid.some((v) => v.id === m));
  let n = 0;
  for (const m of ids) {
    const r = await one("INSERT INTO checkins (party_id, member_id, event_id, by_email) VALUES ($1,$2,$3,$4) ON CONFLICT (member_id, event_id) DO NOTHING RETURNING id", [partyId, m, eventId, by]);
    if (r) n++;
  }
  return n;
}

export const undoCheckin = (id: string) => one<{ party_id: string; event_id: string }>("DELETE FROM checkins WHERE id=$1 RETURNING party_id, event_id", [id]);

/** Expected (people in confirmed parties who may attend) and checked-in counts for each event. */
export async function eventCounts() {
  const s = await getSettings();
  const events = await eventsOfSite();
  const [all] = await q<{ n: number; listed: number }>(
    `SELECT count(m.id)::int AS n, count(m.id) FILTER (WHERE p.ceremony)::int AS listed FROM party_members m JOIN parties p ON p.id=m.party_id WHERE p.status='attending'`);
  const done = await q<{ event_id: string; n: number }>("SELECT event_id, count(*)::int AS n FROM checkins GROUP BY event_id");
  return events.map((e) => ({ ...e, expected: e.restricted && s.restricted.enabled ? all?.listed ?? 0 : all?.n ?? 0, inCount: done.find((d) => d.event_id === e.id)?.n ?? 0 }));
}

export const recentCheckins = (eventId: string) => q<{ id: string; party_id: string; label: string; name: string; checked_in_at: string; by_email: string | null }>(
  `SELECT c.id, c.party_id, p.label, trim(m.first_name || ' ' || m.last_name) AS name, c.checked_in_at::text AS checked_in_at, c.by_email
     FROM checkins c JOIN parties p ON p.id=c.party_id JOIN party_members m ON m.id=c.member_id
    WHERE c.event_id=$1 ORDER BY c.checked_in_at DESC LIMIT 25`, [eventId]);

/** Parties whose names match, for guests at the door without their phone. */
export async function findParties(term: string) {
  const t = `%${term.trim().toLowerCase().replace(/[%_]/g, "")}%`;
  if (t.length < 4) return [];
  return q<{ id: string; label: string; status: string; entry_version: number }>(
    `SELECT DISTINCT p.id, p.label, p.status, p.entry_version FROM parties p JOIN party_members m ON m.party_id=p.id
      WHERE lower(p.label) LIKE $1 OR lower(m.first_name || ' ' || m.last_name) LIKE $1 ORDER BY p.label LIMIT 15`, [t]);
}

/** A new code for a party; the old one stops working at the door. */
export async function reissueCode(partyId: string) {
  return one<{ entry_version: number }>("UPDATE parties SET entry_version = entry_version + 1, updated_at=now() WHERE id=$1 RETURNING entry_version", [partyId]);
}

/** The QR image (SVG markup) for a party's pass: it opens their check-in page on a staff phone. */
export async function passQrSvg(scanUrl: string) {
  const QRCode = (await import("qrcode")).default;
  return QRCode.toString(scanUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#1f1b18", light: "#ffffff" } });
}
export async function passQrPng(scanUrl: string) {
  const QRCode = (await import("qrcode")).default;
  return QRCode.toBuffer(scanUrl, { type: "png", margin: 2, width: 900, errorCorrectionLevel: "M" });
}
